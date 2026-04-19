package com.wikilive.dto;

import java.time.Instant;

/**
 * Payload for creating a new share link. All fields optional.
 *
 * @param name        human-friendly label (displayed in the Share modal list)
 * @param createdBy   nickname of the user issuing the link (from client identity)
 * @param expiresAt   absolute expiration instant; {@code null} = never expires
 */
public record ShareLinkCreateRequest(
        String name,
        String createdBy,
        Instant expiresAt
) {}
