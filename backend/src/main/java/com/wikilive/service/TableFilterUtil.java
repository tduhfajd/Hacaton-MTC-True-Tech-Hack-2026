package com.wikilive.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.wikilive.dto.BindingEvaluateRequest.BindingClauseDto;
import com.wikilive.dto.BindingEvaluateRequest.BindingFilterDto;
import java.util.ArrayList;
import java.util.List;

/**
 * In-memory filter/sort helpers shared between live bindings and natural-language
 * {@code /ask} queries. Comparators mirror {@link BindingEvaluationService} semantics:
 * numeric comparison when both sides parse as numbers, string comparison otherwise.
 */
public final class TableFilterUtil {

    private TableFilterUtil() {}

    public static List<JsonNode> applyFilter(List<JsonNode> records, BindingFilterDto filter) {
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

    public static List<JsonNode> applySort(List<JsonNode> records, String field, String direction) {
        if (field == null || field.isBlank()) return records;
        boolean asc = direction == null || !"desc".equalsIgnoreCase(direction.trim());
        List<JsonNode> sorted = new ArrayList<>(records);
        sorted.sort((a, b) -> {
            JsonNode av = a.path("fields").get(field);
            JsonNode bv = b.path("fields").get(field);
            Object ao = av == null || av.isNull() ? null : jsonToScalar(av);
            Object bo = bv == null || bv.isNull() ? null : jsonToScalar(bv);
            int cmp = compareForSort(ao, bo);
            return asc ? cmp : -cmp;
        });
        return sorted;
    }

    private static boolean evalClause(JsonNode fields, BindingClauseDto clause) {
        if (clause.field() == null) return false;
        JsonNode v = fields.get(clause.field());
        String op = clause.op() == null ? "=" : clause.op();
        Object right = clause.value();

        if (v == null || v.isNull()) {
            // Explicit null semantics: "!=" to non-null is true, equality/comparisons are false.
            return "!=".equals(op) && right != null && !"".equals(right);
        }
        Object left = jsonToScalar(v);
        return compare(left, right, op);
    }

    private static Object jsonToScalar(JsonNode n) {
        if (n.isNumber()) return n.decimalValue();
        if (n.isBoolean()) return n.booleanValue();
        return n.asText();
    }

    private static boolean compare(Object left, Object right, String op) {
        if (op == null) return false;
        // "contains" is always text-based
        if ("contains".equalsIgnoreCase(op)) {
            String ls = left == null ? "" : left.toString();
            String rs = right == null ? "" : right.toString();
            return ls.toLowerCase().contains(rs.toLowerCase());
        }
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

    private static int compareForSort(Object a, Object b) {
        if (a == null && b == null) return 0;
        if (a == null) return 1; // nulls last
        if (b == null) return -1;
        Double an = toNumber(a);
        Double bn = toNumber(b);
        if (an != null && bn != null) return Double.compare(an, bn);
        return a.toString().compareToIgnoreCase(b.toString());
    }

    private static Double toNumber(Object o) {
        if (o instanceof Number n) return n.doubleValue();
        if (o instanceof String s) {
            try { return Double.parseDouble(s); } catch (NumberFormatException ignored) { return null; }
        }
        return null;
    }
}
