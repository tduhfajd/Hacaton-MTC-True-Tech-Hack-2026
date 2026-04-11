package com.wikilive.repo;

import com.wikilive.model.PageVersion;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PageVersionRepository extends JpaRepository<PageVersion, UUID> {

    List<PageVersion> findByPageIdOrderByRevisionDesc(UUID pageId);

    Optional<PageVersion> findByPageIdAndRevision(UUID pageId, int revision);
}
