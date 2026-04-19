package com.wikilive.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Minimal page payload for the anonymous read-only view behind a share link.
 *
 * <p>Deliberately omits internal IDs the recipient does not need
 * ({@code parentId}, {@code sortIndex}, backlinks) and never exposes the
 * raw share token of the underlying page or the page's revision history.</p>
 */
public record PublicSharedPageResponse(
        UUID pageId,
        String title,
        String icon,
        String coverType,
        String coverValue,
        String content,
        int revision,
        Instant updatedAt,
        String sharedBy,
        String shareName,
        Instant sharedAt,
        Instant expiresAt
) {}
