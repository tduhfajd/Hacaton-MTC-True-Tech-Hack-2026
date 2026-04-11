package com.wikilive.dto;

public record PageMetaRequest(
        String title,
        String icon,
        String coverType,
        String coverValue,
        Boolean favorite
) {}
