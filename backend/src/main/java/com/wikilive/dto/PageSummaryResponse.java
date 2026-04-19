package com.wikilive.dto;

import com.wikilive.model.WikiPage;
import java.time.Instant;
import java.util.UUID;

public record PageSummaryResponse(
        UUID id,
        String title,
        String icon,
        boolean favorite,
        UUID parentId,
        Double sortIndex,
        int revision,
        Instant updatedAt
) {
    public static PageSummaryResponse from(WikiPage p) {
        return new PageSummaryResponse(
                p.getId(), p.getTitle(), p.getIcon(), p.isFavorite(),
                p.getParentId(), p.getSortIndex(),
                p.getRevision(), p.getUpdatedAt());
    }
}
