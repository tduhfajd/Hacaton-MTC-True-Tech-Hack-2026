package com.wikilive.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.wikilive.dto.TableSummaryDto;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Shared compact-snapshot builder for AI features that need to ground an LLM request in real
 * MWS Tables data without blowing up the prompt budget. Extracted from {@code FactCheckService}
 * so {@code DigestService} and future readers (ask-table, etc.) can reuse the exact same
 * serialisation contract and catalog lookup.
 *
 * <p>The snapshot is deliberately **lossy**: records are capped ({@link #DEFAULT_MAX_RECORDS}
 * by default), primitive values are flattened via {@link #jsonToPlain}, and optional
 * {@code fieldHints} act as a soft whitelist so clients can steer the LLM toward specific
 * columns. Consumers should always respect {@link Snapshot#records()} ordering — the backing
 * MWS API returns records in view order which is exactly what the user sees on the page.
 */
@Component
public class TableSnapshotUtil {

    private static final Logger log = LoggerFactory.getLogger(TableSnapshotUtil.class);

    /** Sensible per-table record cap — balances LLM context size and signal density. */
    public static final int DEFAULT_MAX_RECORDS = 50;

    private final TablesProxyService tables;

    public TableSnapshotUtil(TablesProxyService tables) {
        this.tables = tables;
    }

    /**
     * Reads {@code listTables()} once and indexes the result by tableId. Returned map
     * preserves insertion order for deterministic iteration; never null, may be empty if
     * the upstream call fails (logged as WARN — callers decide whether that's fatal).
     */
    public Map<String, TableSummaryDto> loadCatalog() {
        Map<String, TableSummaryDto> out = new LinkedHashMap<>();
        try {
            for (TableSummaryDto t : tables.listTables()) {
                out.put(t.id(), t);
            }
        } catch (Exception e) {
            log.warn("snapshot: cannot list tables: {}", e.getMessage());
        }
        return out;
    }

    /**
     * Best-effort fetch of the column schema for a datasheet, flattened to {@code name → type}.
     * Used by AI services that need to tell the LLM "this column is {@code DateTime}, its values
     * are ms-since-epoch" so date comparisons and overdue checks actually work. Never throws:
     * on any failure returns an empty map and logs a WARN — callers should treat the absence of
     * types as "LLM won't get the hint" rather than a hard error.
     */
    public Map<String, String> loadFieldTypes(String tableId) {
        Map<String, String> out = new LinkedHashMap<>();
        if (tableId == null || tableId.isBlank()) return out;
        try {
            JsonNode payload = tables.fetchFields(tableId);
            JsonNode arr = payload == null ? null : payload.path("data").path("fields");
            if (arr == null || !arr.isArray()) return out;
            for (JsonNode f : arr) {
                String name = f.path("name").asText("");
                if (name.isBlank()) continue;
                String type = f.path("type").asText("");
                out.put(name, type);
            }
        } catch (Exception e) {
            log.warn("snapshot: cannot load field types for {}: {}", tableId, e.getMessage());
        }
        return out;
    }

    /**
     * Build a compact snapshot of a single table, capped at {@code maxRecords}. Field
     * filtering is a soft whitelist — empty / null means «include every column».
     */
    public Snapshot snapshot(TableSummaryDto meta, List<String> fieldHints, int maxRecords) {
        int cap = maxRecords > 0 ? maxRecords : DEFAULT_MAX_RECORDS;
        JsonNode payload = tables.fetchRecords(meta.id(), meta.defaultViewId(), cap);
        JsonNode recs = payload == null ? null : payload.path("data").path("records");
        List<Map<String, Object>> compact = new ArrayList<>();
        if (recs != null && recs.isArray()) {
            int i = 0;
            for (JsonNode r : recs) {
                if (i++ >= cap) break;
                JsonNode fields = r.path("fields");
                Map<String, Object> row = new LinkedHashMap<>();
                if (fields != null && fields.isObject()) {
                    fields.fields().forEachRemaining(e -> {
                        if (fieldHints != null && !fieldHints.isEmpty()
                                && !fieldHints.contains(e.getKey())) return;
                        row.put(e.getKey(), jsonToPlain(e.getValue()));
                    });
                }
                compact.add(row);
            }
        }
        return new Snapshot(meta.id(), meta.name(), compact);
    }

    /**
     * Flatten a {@link JsonNode} leaf into a JSON-serialisable primitive (or {@code String}
     * fallback). Used when we turn rich MWS Tables fields (attachments, multi-select, etc.)
     * into something the LLM can reason about without losing too much detail.
     */
    public static Object jsonToPlain(JsonNode v) {
        if (v == null || v.isNull()) return null;
        if (v.isTextual()) return v.asText();
        if (v.isNumber()) return v.numberValue();
        if (v.isBoolean()) return v.asBoolean();
        return v.toString();
    }

    /**
     * Compact table view tailored for LLM grounding. {@link #toLlmMap()} is the stable
     * JSON shape we feed to every AI service — adding/removing fields here is a
     * prompt-contract change and must be kept in sync with system prompts in
     * {@code FactCheckService} and {@code DigestService}.
     */
    public record Snapshot(String tableId, String tableName, List<Map<String, Object>> records) {
        public int recordCount() {
            return records == null ? 0 : records.size();
        }

        public Map<String, Object> toLlmMap() {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("tableId", tableId);
            out.put("tableName", tableName);
            out.put("recordCount", recordCount());
            out.put("records", records == null ? List.of() : records);
            return out;
        }
    }
}
