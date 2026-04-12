package com.wikilive.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record PageUpdateRequest(
        @Size(max = 500) String title,
        @NotNull String content,
        @NotNull Integer expectedRevision,
        String author
) {}
