package com.wikilive.dto;

public record AskTableRequest(
        String question,
        String tableId,
        Integer limit) {}
