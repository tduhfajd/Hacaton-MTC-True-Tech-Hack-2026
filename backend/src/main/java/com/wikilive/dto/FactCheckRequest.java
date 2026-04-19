package com.wikilive.dto;

import java.util.List;

/**
 * Input for {@code POST /api/ai/fact-check}: plain text of the page plus the list of tables
 * that are currently embedded in that page (via {@code embeddedTable} / {@code askTable} nodes).
 * The service pulls actual records from MWS Tables for each {@code tableId}, then asks the LLM
 * to cross-check numeric / date / name claims in the prose against those records.
 *
 * <p>{@link TableRef#fieldHints} is a soft filter: when the client knows which columns are
 * referenced (e.g. «Приоритет» from a previous binding), it may narrow the LLM's attention.
 * Empty or null means «consider every column».
 */
public record FactCheckRequest(
        String pageText,
        List<TableRef> tables) {

    public record TableRef(
            String tableId,
            List<String> fieldHints) {}
}
