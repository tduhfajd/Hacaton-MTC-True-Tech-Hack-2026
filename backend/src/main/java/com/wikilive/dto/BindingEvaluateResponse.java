package com.wikilive.dto;

import java.util.List;

public record BindingEvaluateResponse(List<BindingResult> results) {

    public record BindingResult(
            boolean ok,
            Object value,
            String displayValue,
            String error,
            int matchedRecords,
            String fetchedAt) {}
}
