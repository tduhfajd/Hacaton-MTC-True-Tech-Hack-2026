package com.wikilive.dto;

/**
 * Request body for {@code POST /api/tables}.
 *
 * <p>{@code template} picks a canned schema so the frontend doesn't have to describe each
 * field over the wire (MWS Tables Fusion v1 demands fully-specified {@code property}
 * objects per field — something the UI shouldn't have to know about). Today only
 * {@code "extract-tasks"} is supported; the enum form leaves room to add more
 * (e.g. {@code "risks"}, {@code "meetings"}) without breaking the contract.
 *
 * <p>{@code name} is shown in the MWS Tables sidebar and must be non-blank — we trim
 * and reject empty strings at the controller edge.
 */
public record CreateTableRequest(String name, String template) {

    /** Canonical template name used by the {@code /extract-tasks} wizard. */
    public static final String TEMPLATE_EXTRACT_TASKS = "extract-tasks";

    /** Returns {@code template} with {@link #TEMPLATE_EXTRACT_TASKS} as the default. */
    public String templateOrDefault() {
        return (template == null || template.isBlank()) ? TEMPLATE_EXTRACT_TASKS : template;
    }
}
