package com.wikilive.dto;

import jakarta.validation.constraints.Size;
import java.util.UUID;

public record PageCreateRequest(
        @Size(max = 500) String title,
        String content,
        UUID parentId
) {
    public PageCreateRequest(String title, String content) {
        this(title, content, null);
    }
}
