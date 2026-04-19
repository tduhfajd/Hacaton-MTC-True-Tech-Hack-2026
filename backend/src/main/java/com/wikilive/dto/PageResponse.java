package com.wikilive.dto;

import com.wikilive.model.WikiPage;
import java.time.Instant;
import java.util.UUID;

public record PageResponse(
        UUID id,
        String title,
        String icon,
        String coverType,
        String coverValue,
        boolean favorite,
        UUID parentId,
        Double sortIndex,
        String content,
        int revision,
        Instant createdAt,
        Instant updatedAt
) {
    public static PageResponse from(WikiPage p) {
        return new PageResponse(
                p.getId(), p.getTitle(), p.getIcon(),
                p.getCoverType(), p.getCoverValue(), p.isFavorite(),
                p.getParentId(), p.getSortIndex(),
                p.getContent(), p.getRevision(),
                p.getCreatedAt(), p.getUpdatedAt());
    }
}
