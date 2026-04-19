package com.wikilive.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "wiki_pages")
public class WikiPage {

    @Id
    private UUID id;

    @Column(nullable = false, length = 500)
    private String title;

    @Column(length = 50)
    private String icon;

    @Column(name = "cover_type", length = 20)
    private String coverType;

    @Column(name = "cover_value", length = 500)
    private String coverValue;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String content;

    @Column(name = "is_favorite", nullable = false)
    private boolean favorite = false;

    @Column(name = "parent_id")
    private UUID parentId;

    /**
     * Relative order among siblings under the same {@code parentId}.
     * Using a double makes it cheap to insert between existing siblings —
     * just take the average of the two neighbours' sort_index values.
     */
    @Column(name = "sort_index")
    private Double sortIndex;

    @Column(nullable = false)
    private int revision = 1;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (id == null) {
            id = UUID.randomUUID();
        }
        if (createdAt == null) {
            createdAt = now;
        }
        if (sortIndex == null) {
            sortIndex = (double) now.toEpochMilli();
        }
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getIcon() { return icon; }
    public void setIcon(String icon) { this.icon = icon; }
    public String getCoverType() { return coverType; }
    public void setCoverType(String coverType) { this.coverType = coverType; }
    public String getCoverValue() { return coverValue; }
    public void setCoverValue(String coverValue) { this.coverValue = coverValue; }
    public boolean isFavorite() { return favorite; }
    public void setFavorite(boolean favorite) { this.favorite = favorite; }
    public UUID getParentId() { return parentId; }
    public void setParentId(UUID parentId) { this.parentId = parentId; }
    public Double getSortIndex() { return sortIndex; }
    public void setSortIndex(Double sortIndex) { this.sortIndex = sortIndex; }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public int getRevision() {
        return revision;
    }

    public void setRevision(int revision) {
        this.revision = revision;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
