package com.wikilive.dto;

import java.util.List;

/**
 * Input for {@code POST /api/ai/digest}: a list of tables currently embedded on the page plus
 * an optional time window (hours) that the LLM should interpret as «show me only things that
 * moved recently».
 *
 * <p>The backend does not filter records by {@code updatedAt} itself — MWS Tables Fusion v1
 * exposes that field inconsistently — it just passes {@code timeWindowHours} to the prompt so
 * the model can use it as a soft hint when records carry timestamps, and otherwise fall back
 * to «the most recent items in view order».
 *
 * <p>Same {@link TableRef} shape as {@code /fact-check} so the frontend can reuse its table
 * collector logic.
 */
public record DigestRequest(
        List<TableRef> tables,
        Integer timeWindowHours) {

    public record TableRef(
            String tableId,
            List<String> fieldHints) {}
}
