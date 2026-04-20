package com.wikilive.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.wikilive.dto.BindingEvaluateRequest.BindingFilterDto;
import java.util.List;
import java.util.Map;

/**
 * Response of {@code POST /api/ai/ask-table}. Returns the LLM-generated structured query
 * (filter + sort + projected fields) alongside the matching records so the UI can both
 * render results and show the user <em>how</em> the natural-language question was
 * interpreted. Field names are always validated against the table schema before filtering,
 * so either {@code ok=true} with a clean query or {@code ok=false} with an explicit reason.
 *
 * {@code fieldTypes} carries the name → type map of the chosen table's schema
 * (e.g. {@code {"deadline": "DateTime", "hours": "Number"}}) so the UI can format
 * ms-timestamps as dates and numbers with locale grouping — same heuristic we use
 * for embedded tables. Empty map when {@code ok=false} or the schema wasn't loaded.
 */
public record AskTableResponse(
        boolean ok,
        String tableId,
        String tableName,
        GeneratedQuery generatedQuery,
        List<String> projectedFields,
        Map<String, String> fieldTypes,
        List<JsonNode> records,
        int matchedRecords,
        String error) {

    public record GeneratedQuery(
            BindingFilterDto filter,
            SortClause sort,
            Integer limit) {}

    public record SortClause(String field, String direction) {}
}
