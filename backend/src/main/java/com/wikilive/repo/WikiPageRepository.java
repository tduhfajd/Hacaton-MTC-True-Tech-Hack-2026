package com.wikilive.repo;

import com.wikilive.model.WikiPage;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WikiPageRepository extends JpaRepository<WikiPage, UUID> {

    List<WikiPage> findAllByOrderByUpdatedAtDesc();
}
