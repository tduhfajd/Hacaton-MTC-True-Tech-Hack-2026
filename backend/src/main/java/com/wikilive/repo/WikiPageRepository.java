package com.wikilive.repo;

import com.wikilive.model.WikiPage;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WikiPageRepository extends JpaRepository<WikiPage, UUID> {

    List<WikiPage> findAllByOrderByUpdatedAtDesc();

    Page<WikiPage> findAllByOrderByUpdatedAtDesc(Pageable pageable);

    /** Flat tree snapshot: all pages, deterministically ordered by sort_index then updated_at. */
    @Query("SELECT p FROM WikiPage p ORDER BY COALESCE(p.sortIndex, 0) ASC, p.updatedAt DESC")
    List<WikiPage> findAllForTree();

    /** Siblings under the given parent (parent may be null for root-level pages). */
    @Query("SELECT p FROM WikiPage p WHERE "
            + "(:parentId IS NULL AND p.parentId IS NULL) OR (p.parentId = :parentId) "
            + "ORDER BY COALESCE(p.sortIndex, 0) ASC, p.updatedAt DESC")
    List<WikiPage> findSiblings(@Param("parentId") UUID parentId);

    /** All direct children of the given page. */
    List<WikiPage> findByParentId(UUID parentId);

    @Query("SELECT p FROM WikiPage p WHERE LOWER(p.title) LIKE LOWER(CONCAT('%', :q, '%')) " +
           "OR LOWER(p.content) LIKE LOWER(CONCAT('%', :q, '%')) ORDER BY p.updatedAt DESC")
    List<WikiPage> searchByQuery(@Param("q") String q);
}
