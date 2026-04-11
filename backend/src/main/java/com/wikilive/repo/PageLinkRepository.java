package com.wikilive.repo;

import com.wikilive.model.PageLink;
import com.wikilive.model.WikiPage;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PageLinkRepository extends JpaRepository<PageLink, UUID> {

    void deleteByFromPageId(UUID fromPageId);

    @Query(
            "SELECT w FROM WikiPage w JOIN PageLink l ON w.id = l.fromPageId WHERE l.toPageId = :toId ORDER BY w.updatedAt DESC")
    List<WikiPage> findSourcePagesLinkingTo(@Param("toId") UUID toId);
}
