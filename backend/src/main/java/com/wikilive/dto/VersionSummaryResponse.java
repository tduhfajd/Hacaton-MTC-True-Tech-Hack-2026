package com.wikilive.dto;

import com.wikilive.model.PageVersion;
import java.time.Instant;
import java.util.UUID;

public record VersionSummaryResponse(
        UUID id,
        int revision,
        String title,
        String author,
        Instant createdAt
) {
    public static VersionSummaryResponse from(PageVersion v) {
        return new VersionSummaryResponse(v.getId(), v.getRevision(), v.getTitle(), v.getAuthor(), v.getCreatedAt());
    }
}
