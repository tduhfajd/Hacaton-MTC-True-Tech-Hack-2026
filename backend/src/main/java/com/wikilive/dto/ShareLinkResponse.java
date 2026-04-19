package com.wikilive.dto;

import com.wikilive.model.ShareLink;
import java.time.Instant;
import java.util.UUID;

/**
 * Full share-link representation for the page owner (includes the token, so
 * the owner can copy the URL again without re-creating the link).
 */
public record ShareLinkResponse(
        UUID id,
        UUID pageId,
        String token,
        String name,
        String createdBy,
        Instant createdAt,
        Instant expiresAt,
        Instant revokedAt,
        boolean active
) {
    public static ShareLinkResponse from(ShareLink link, Instant now) {
        return new ShareLinkResponse(
                link.getId(),
                link.getPageId(),
                link.getToken(),
                link.getName(),
                link.getCreatedBy(),
                link.getCreatedAt(),
                link.getExpiresAt(),
                link.getRevokedAt(),
                link.isActive(now)
        );
    }
}
