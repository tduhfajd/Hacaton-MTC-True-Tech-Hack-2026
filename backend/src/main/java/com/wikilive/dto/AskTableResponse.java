package com.wikilive.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.wikilive.dto.BindingEvaluateRequest.BindingFilterDto;
import java.util.List;

/**
 * Response of {@code POST /api/ai/ask-table}. Returns the LLM-generated structured query
 * (filter + sort + projected fields) alongside the matching records so the UI can both
 * render results and show the user <em>how</em> the natural-language question was
 * interpreted. Field names are always validated against the table schema before filtering,
 * so either {@code ok=true} with a clean query or {@code ok=false} with an explicit reason.
 */
public record AskTableResponse(
        boolean ok,
        String tableId,
        String tableName,
        GeneratedQuery generatedQuery,
        List<String> projectedFields,
        List<JsonNode> records,
        int matchedRecords,
        String error) {

    public record GeneratedQuery(
            BindingFilterDto filter,
            SortClause sort,
            Integer limit) {}

    public record SortClause(String field, String direction) {}
}
