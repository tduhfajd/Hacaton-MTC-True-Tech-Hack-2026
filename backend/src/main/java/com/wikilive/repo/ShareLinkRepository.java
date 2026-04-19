package com.wikilive.repo;

import com.wikilive.model.ShareLink;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShareLinkRepository extends JpaRepository<ShareLink, UUID> {

    Optional<ShareLink> findByToken(String token);

    List<ShareLink> findByPageIdOrderByCreatedAtDesc(UUID pageId);

    void deleteByPageId(UUID pageId);
}
