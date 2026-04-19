package com.wikilive.dto;

import java.util.List;

/**
 * Output of {@code POST /api/ai/fact-check}. One {@link Issue} per claim the LLM decided to
 * surface — {@code isMismatch=true} means «текст расходится с таблицей», {@code false} means
 * «совпадает, но мы всё равно показываем для контекста» (UI фильтрует если нужно). All
 * validation / AI errors come back as {@code ok=false} with a human-readable {@code error}
 * (same pattern as {@code /ask-table}, {@code /extract-tasks}).
 */
public record FactCheckResponse(
        boolean ok,
        List<Issue> issues,
        String error) {

    /**
     * Single fact-check verdict.
     *
     * @param claim       literal phrase quoted from the document (used for inline highlight)
     * @param claimValue  parsed value in the prose («10», «15.11», «Alice»)
     * @param tableId     where we looked
     * @param tableName   human-readable table title for the sidebar
     * @param field       column name we compared against (may be null if LLM used multiple)
     * @param tableValue  actual value/aggregate found in the table («15», «2025-11-14», …)
     * @param isMismatch  true if values diverge
     * @param explanation short reasoning for the sidebar tooltip
     */
    public record Issue(
            String claim,
            String claimValue,
            String tableId,
            String tableName,
            String field,
            String tableValue,
            boolean isMismatch,
            String explanation) {}
}
