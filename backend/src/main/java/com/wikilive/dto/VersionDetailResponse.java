package com.wikilive.dto;

import com.wikilive.model.PageVersion;
import java.time.Instant;
import java.util.UUID;

public record VersionDetailResponse(
        UUID id,
        UUID pageId,
        int revision,
        String title,
        String content,
        String author,
        Instant createdAt
) {
    public static VersionDetailResponse from(PageVersion v) {
        return new VersionDetailResponse(
                v.getId(), v.getPageId(), v.getRevision(), v.getTitle(), v.getContent(), v.getAuthor(), v.getCreatedAt());
    }
}
