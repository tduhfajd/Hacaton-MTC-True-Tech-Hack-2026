package com.wikilive.dto;

import java.util.List;

/**
 * Output of {@code POST /api/ai/extract-tasks}. Pure <em>suggestion</em> payload — the backend
 * never creates records here, it lists candidate tasks together with the target field mapping
 * the UI should use for the subsequent batch-create call (see
 * {@link BatchCreateRecordsRequest}). All validation errors (AI off, blank input, invalid JSON,
 * unknown table) return {@code ok=false} with a human-readable {@code error} so the UI can
 * inline the failure like {@code /ask} does, without HTTP 500s.
 */
public record ExtractTasksResponse(
        boolean ok,
        String tableId,
        String tableName,
        FieldMapping fieldMapping,
        List<ExtractedTask> suggestions,
        String error) {

    /**
     * Maps logical slots ({@code title/assignee/dueDate}) to actual column names in the target
     * table. Resolved server-side by matching caller-supplied hints first, otherwise by a
     * small list of common Russian/English synonyms so the wizard works on demo tables out of
     * the box.
     */
    public record FieldMapping(String titleField, String assigneeField, String dueDateField) {}

    /** One extracted candidate task. {@code sourceText} points back to the original snippet
     *  in the document so the UI can highlight it once the task is committed. */
    public record ExtractedTask(
            String title,
            String assignee,
            String dueDate,
            String sourceText) {}
}
