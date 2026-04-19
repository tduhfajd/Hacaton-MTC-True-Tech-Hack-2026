package com.wikilive.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.wikilive.dto.BindingEvaluateRequest.BindingClauseDto;
import com.wikilive.dto.BindingEvaluateRequest.BindingFilterDto;
import com.wikilive.dto.BindingEvaluateRequest.BindingQueryDto;
import com.wikilive.dto.BindingEvaluateResponse.BindingResult;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Evaluates a batch of inline-binding queries ({@code {{table:x.count() where y="z"}}}) by
 * fetching the underlying MWS table once per tableId and running aggregation/filtering
 * in-memory.
 *
 * <p>A short-TTL cache (default 10 s) is intentional: all bindings on a page open together
 * hit the same table simultaneously, so we coalesce them into one upstream call. Polls
 * every 30 s from the browser naturally exceed the TTL, so data stays fresh on the user's
 * scale even though we protect MWS from burst traffic.
 */
@Service
public class BindingEvaluationService {

    private static final Logger log = LoggerFactory.getLogger(BindingEvaluationService.class);
    private static final Duration CACHE_TTL = Duration.ofSeconds(10);
    private static final int MAX_BATCH_SIZE = 50;

    private final TablesProxyService tables;
    private final ConcurrentHashMap<String, CacheEntry> cache = new ConcurrentHashMap<>();

    public BindingEvaluationService(TablesProxyService tables) {
        this.tables = tables;
    }

    public List<BindingResult> evaluate(List<BindingQueryDto> bindings) {
        if (bindings == null || bindings.isEmpty()) {
            return List.of();
        }
        if (bindings.size() > MAX_BATCH_SIZE) {
            throw new ResponseStatusException(
                    org.springframework.http.HttpStatus.PAYLOAD_TOO_LARGE,
                    "Batch too large: " + bindings.size() + " > " + MAX_BATCH_SIZE);
        }
        List<BindingResult> out = new ArrayList<>(bindings.size());
        for (BindingQueryDto q : bindings) {
            out.add(evaluateSingle(q));
        }
        return out;
    }

    private BindingResult evaluateSingle(BindingQueryDto q) {
        if (q == null || q.tableId() == null || q.tableId().isBlank()) {
            return fail("не указан tableId");
        }
        final String agg = q.aggregation() == null ? "value" : q.aggregation();
        try {
            CacheEntry entry = loadRecords(q.tableId());
            List<JsonNode> filtered = applyFilter(entry.records, q.filter());
            Object value = aggregate(filtered, agg, q.field());
            return new BindingResult(
                    true,
                    value,
                    toDisplay(value),
                    null,
                    filtered.size(),
                    entry.fetchedAt.toString());
        } catch (ResponseStatusException rse) {
            log.warn("binding eval upstream error table={}: {}", q.tableId(), rse.getReason());
            return fail(rse.getReason() == null ? "upstream error" : rse.getReason());
        } catch (BindingException e) {
            return fail(e.getMessage());
        } catch (RuntimeException e) {
            log.warn("binding eval failed table={}", q.tableId(), e);
            return fail(e.getMessage());
        }
    }

    private CacheEntry loadRecords(String tableId) {
        Instant now = Instant.now();
        CacheEntry hit = cache.get(tableId);
        if (hit != null && Duration.between(hit.fetchedAt, now).compareTo(CACHE_TTL) < 0) {
            return hit;
        }
        JsonNode payload = tables.fetchRecords(tableId, null, 1000);
        List<JsonNode> records = new ArrayList<>();
        JsonNode arr = payload == null ? null : payload.path("data").path("records");
        if (arr != null && arr.isArray()) {
            for (JsonNode rec : arr) {
                records.add(rec);
            }
        }
        CacheEntry fresh = new CacheEntry(List.copyOf(records), now);
        cache.put(tableId, fresh);
        return fresh;
    }

    private List<JsonNode> applyFilter(List<JsonNode> records, BindingFilterDto filter) {
        if (filter == null || filter.clauses() == null || filter.clauses().isEmpty()) {
            return records;
        }
        final String logic = filter.logic() == null ? "and" : filter.logic().toLowerCase();
        List<JsonNode> out = new ArrayList<>();
        for (JsonNode rec : records) {
            JsonNode fields = rec.path("fields");
            if (!fields.isObject()) continue;
            boolean matches = logic.equals("or")
                    ? filter.clauses().stream().anyMatch(c -> evalClause(fields, c))
                    : filter.clauses().stream().allMatch(c -> evalClause(fields, c));
            if (matches) out.add(rec);
        }
        return out;
    }

    private boolean evalClause(JsonNode fields, BindingClauseDto clause) {
        if (clause.field() == null) return false;
        JsonNode v = fields.get(clause.field());
        if (v == null || v.isNull()) return false;
        Object left = jsonToScalar(v);
        Object right = clause.value();
        return compare(left, right, clause.op());
    }

    private static Object jsonToScalar(JsonNode n) {
        if (n.isNumber()) return n.decimalValue();
        if (n.isBoolean()) return n.booleanValue();
        return n.asText();
    }

    @SuppressWarnings({"rawtypes", "unchecked"})
    private static boolean compare(Object left, Object right, String op) {
        if (op == null) return false;
        // Numeric comparison if both sides look numeric
        Double ln = toNumber(left);
        Double rn = toNumber(right);
        if (ln != null && rn != null) {
            int cmp = Double.compare(ln, rn);
            return switch (op) {
                case "=" -> cmp == 0;
                case "!=" -> cmp != 0;
                case "<" -> cmp < 0;
                case ">" -> cmp > 0;
                case "<=" -> cmp <= 0;
                case ">=" -> cmp >= 0;
                default -> false;
            };
        }
        // Fall back to string comparison on the text representation
        String ls = left == null ? "" : left.toString();
        String rs = right == null ? "" : right.toString();
        int cmp = ls.compareTo(rs);
        return switch (op) {
            case "=" -> ls.equals(rs);
            case "!=" -> !ls.equals(rs);
            case "<" -> cmp < 0;
            case ">" -> cmp > 0;
            case "<=" -> cmp <= 0;
            case ">=" -> cmp >= 0;
            default -> false;
        };
    }

    private static Double toNumber(Object o) {
        if (o instanceof Number n) return n.doubleValue();
        if (o instanceof String s) {
            try { return Double.parseDouble(s); } catch (NumberFormatException ignored) { return null; }
        }
        return null;
    }

    private Object aggregate(List<JsonNode> records, String agg, String field) {
        return switch (agg) {
            case "count" -> records.size();
            case "sum" -> {
                String fname = requireFieldName(field, agg);
                yield fieldStream(records, fname).sum();
            }
            case "avg" -> {
                String fname = requireFieldName(field, agg);
                double[] arr = fieldStream(records, fname).toArray();
                if (arr.length == 0) yield 0.0;
                double sum = 0;
                for (double x : arr) sum += x;
                yield sum / arr.length;
            }
            case "min" -> {
                String fname = requireFieldName(field, agg);
                double[] arr = fieldStream(records, fname).toArray();
                if (arr.length == 0) yield null;
                double min = arr[0];
                for (double x : arr) if (x < min) min = x;
                yield min;
            }
            case "max" -> {
                String fname = requireFieldName(field, agg);
                double[] arr = fieldStream(records, fname).toArray();
                if (arr.length == 0) yield null;
                double max = arr[0];
                for (double x : arr) if (x > max) max = x;
                yield max;
            }
            case "value" -> {
                String fname = requireFieldName(field, agg);
                if (records.isEmpty()) yield null;
                JsonNode v = records.get(0).path("fields").get(fname);
                yield v == null || v.isNull() ? null : jsonToScalar(v);
            }
            default -> throw new BindingException("неизвестная агрегация \"" + agg + "\"");
        };
    }

    private static String requireFieldName(String field, String agg) {
        if (field == null || field.isBlank()) {
            throw new BindingException("агрегация " + agg + " требует имя поля");
        }
        return field;
    }

    private static java.util.stream.DoubleStream fieldStream(List<JsonNode> records, String field) {
        return records.stream().mapToDouble(r -> {
            JsonNode v = r.path("fields").get(field);
            if (v == null || v.isNull()) return 0.0;
            if (v.isNumber()) return v.doubleValue();
            try { return Double.parseDouble(v.asText()); } catch (NumberFormatException e) { return 0.0; }
        });
    }

    private static String toDisplay(Object v) {
        if (v == null) return "—";
        if (v instanceof Double d) {
            if (d == Math.floor(d) && !Double.isInfinite(d)) return String.valueOf(d.longValue());
            return String.valueOf(d);
        }
        if (v instanceof java.math.BigDecimal bd) return bd.stripTrailingZeros().toPlainString();
        return Objects.toString(v);
    }

    private static BindingResult fail(String msg) {
        return new BindingResult(false, null, null, msg, 0, Instant.now().toString());
    }

    /** For tests only: clear cache to isolate runs. */
    public void invalidateCacheForTest() {
        cache.clear();
    }

    private record CacheEntry(List<JsonNode> records, Instant fetchedAt) {}

    private static final class BindingException extends RuntimeException {
        BindingException(String message) { super(message); }
    }
}
