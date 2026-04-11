package com.wikilive.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.util.UUID;

@Entity
@Table(
        name = "page_links",
        uniqueConstraints = @UniqueConstraint(name = "uk_page_links_from_to", columnNames = {"from_page_id", "to_page_id"}))
public class PageLink {

    @Id
    private UUID id;

    @Column(name = "from_page_id", nullable = false)
    private UUID fromPageId;

    @Column(name = "to_page_id", nullable = false)
    private UUID toPageId;

    @PrePersist
    void onCreate() {
        if (id == null) {
            id = UUID.randomUUID();
        }
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getFromPageId() {
        return fromPageId;
    }

    public void setFromPageId(UUID fromPageId) {
        this.fromPageId = fromPageId;
    }

    public UUID getToPageId() {
        return toPageId;
    }

    public void setToPageId(UUID toPageId) {
        this.toPageId = toPageId;
    }
}
