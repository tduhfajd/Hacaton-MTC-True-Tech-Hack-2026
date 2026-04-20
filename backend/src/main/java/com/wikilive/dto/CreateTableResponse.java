package com.wikilive.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Response for {@code POST /api/tables}.
 *
 * <p>Same shape as other {@code /api/ai/*} endpoints: {@code ok=false} + {@code error}
 * on failure, HTTP always 200. The UI treats this as a terminal step before the
 * {@code /extract-tasks} wizard continues, so a structured error is more useful than
 * a stack trace on a 502.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CreateTableResponse(
        boolean ok,
        String tableId,
        String tableName,
        String template,
        String error) {

    public static CreateTableResponse success(String tableId, String name, String template) {
        return new CreateTableResponse(true, tableId, name, template, null);
    }

    public static CreateTableResponse failure(String error) {
        return new CreateTableResponse(false, null, null, null, error);
    }
}
