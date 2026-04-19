package com.wikilive.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "collab_states")
public class CollabState {

    @Id
    @Column(name = "document_name", length = 500)
    private String documentName;

    // Intentionally NOT annotated with @Lob. On Postgres + Hibernate 6, @Lob on a
    // byte[] field switches the JDBC binding to Postgres "large objects" (oid),
    // which collides with a BYTEA column and surfaces as SQLState 42804:
    //   column "yjs_state" is of type bytea but expression is of type bigint.
    // A plain byte[] binds as BYTEA, which is exactly what we want for Y.js snapshots.
    @Column(name = "yjs_state", columnDefinition = "BYTEA")
    private byte[] yjsState;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void onSave() {
        updatedAt = Instant.now();
    }

    public String getDocumentName() { return documentName; }
    public void setDocumentName(String documentName) { this.documentName = documentName; }
    public byte[] getYjsState() { return yjsState; }
    public void setYjsState(byte[] yjsState) { this.yjsState = yjsState; }
    public Instant getUpdatedAt() { return updatedAt; }
}
