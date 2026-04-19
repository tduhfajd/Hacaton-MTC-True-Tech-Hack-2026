package com.wikilive.dto;

/**
 * Input for {@code POST /api/ai/extract-tasks}: plain text (selected fragment or the whole page)
 * plus an optional target table. Field-mapping is soft — if the client does not know the target
 * field names, the service falls back to sensible defaults ("Задача"/"title", "Ответственный"/"assignee",
 * "Срок"/"dueDate"). The endpoint never writes to the table; it only returns LLM-extracted
 * suggestions for the UI to confirm before a separate batch-create call.
 */
public record ExtractTasksRequest(
        String text,
        String tableId,
        String titleField,
        String assigneeField,
        String dueDateField) {}
