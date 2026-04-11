package com.wikilive.dto;

public record AiRequest(
        String text,
        String action,
        String lang
) {}
