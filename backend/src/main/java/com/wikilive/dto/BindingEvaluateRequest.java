package com.wikilive.dto;

import java.util.List;

public record BindingEvaluateRequest(List<BindingQueryDto> bindings) {

    public record BindingQueryDto(
            String tableId,
            String aggregation,
            String field,
            BindingFilterDto filter) {}

    public record BindingFilterDto(
            List<BindingClauseDto> clauses,
            String logic) {}

    public record BindingClauseDto(
            String field,
            String op,
            // JSON scalar — String for text, Number for numeric. Jackson will map to Object.
            Object value) {}
}
