package com.wikilive.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Read-only public sharing of a wiki page via an opaque token.
 *
 * <p>Tokens are URL-safe, cryptographically random, and short enough to be
 * pastable. Each link lives independently: revoking one does not affect
 * others for the same page.</p>
 *
 * <p>Invariants enforced at the service layer:</p>
 * <ul>
 *   <li>A link is "active" when {@code revokedAt == null} and either
 *       {@code expiresAt == null} or {@code expiresAt > now}.</li>
 *   <li>Non-active links resolve to HTTP 410 Gone, not 404, so the shared
 *       recipient sees a meaningful message.</li>
 * </ul>
 */
@Entity
@Table(
        name = "share_links",
        indexes = {
                @Index(name = "idx_share_links_page_id", columnList = "page_id"),
                @Index(name = "idx_share_links_token", columnList = "token", unique = true)
        }
)
public class ShareLink {

    @Id
    private UUID id;

    @Column(name = "page_id", nullable = false)
    private UUID pageId;

    /**
     * URL-safe opaque token. ~22 chars of Base64Url over 128 random bits.
     * Stored verbatim because it is already high-entropy; lookups are
     * constant-time by unique index and there is no user-supplied alternative
     * to brute-force.
     */
    @Column(nullable = false, unique = true, length = 64)
    private String token;

    /** Optional human-friendly label (e.g. "Демо для жюри"). */
    @Column(length = 200)
    private String name;

    /** Display name of the user who issued the link (from client identity). */
    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    /** Null means "never expires". */
    @Column(name = "expires_at")
    private Instant expiresAt;

    /** Null means "still active"; once set, the link is permanently dead. */
    @Column(name = "revoked_at")
    private Instant revokedAt;

    @PrePersist
    void onCreate() {
        if (id == null) {
            id = UUID.randomUUID();
        }
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public boolean isActive(Instant now) {
        if (revokedAt != null) return false;
        return expiresAt == null || expiresAt.isAfter(now);
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getPageId() { return pageId; }
    public void setPageId(UUID pageId) { this.pageId = pageId; }
    public String getToken() { return token; }
    public void setToken(String token) { this.token = token; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }
    public Instant getRevokedAt() { return revokedAt; }
    public void setRevokedAt(Instant revokedAt) { this.revokedAt = revokedAt; }
}
