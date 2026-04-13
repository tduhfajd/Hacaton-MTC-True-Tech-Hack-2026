package com.wikilive.dto;

public record AiRequest(
        String text,
        String action,
        String lang,
        String context,
        String followUp
) {}
