package com.wikilive.dto;

import jakarta.validation.constraints.Size;

public record PageCreateRequest(
        @Size(max = 500) String title,
        String content
) {}
