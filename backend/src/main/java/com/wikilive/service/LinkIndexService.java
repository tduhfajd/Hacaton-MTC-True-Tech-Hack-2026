package com.wikilive.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.model.PageLink;
import com.wikilive.repo.PageLinkRepository;
import com.wikilive.repo.WikiPageRepository;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LinkIndexService {

    private static final Logger log = LoggerFactory.getLogger(LinkIndexService.class);
    private final ObjectMapper mapper;
    private final PageLinkRepository links;
    private final WikiPageRepository pages;

    public LinkIndexService(ObjectMapper mapper, PageLinkRepository links, WikiPageRepository pages) {
        this.mapper = mapper;
        this.links = links;
        this.pages = pages;
    }

    @Transactional
    public void reindexOutgoing(UUID fromPageId, String contentJson) {
        links.deleteByFromPageId(fromPageId);
        Set<UUID> targets = extractWikiLinkTargets(contentJson);
        for (UUID toId : targets) {
            if (toId.equals(fromPageId)) {
                continue;
            }
            if (!pages.existsById(toId)) {
                continue;
            }
            PageLink row = new PageLink();
            row.setFromPageId(fromPageId);
            row.setToPageId(toId);
            links.save(row);
        }
    }

    private Set<UUID> extractWikiLinkTargets(String contentJson) {
        Set<UUID> out = new HashSet<>();
        if (contentJson == null || contentJson.isBlank()) {
            return out;
        }
        try {
            JsonNode root = mapper.readTree(contentJson);
            visitNode(root, out);
        } catch (Exception e) {
            log.warn("Failed to parse page content for link extraction: {}", e.getMessage());
        }
        return out;
    }

    private void visitNode(JsonNode node, Set<UUID> out) {
        if (node == null || !node.isObject()) {
            return;
        }
        JsonNode marks = node.get("marks");
        if (marks != null && marks.isArray()) {
            for (JsonNode m : marks) {
                if (!"wikiLink".equals(m.path("type").asText())) {
                    continue;
                }
                String pid = m.path("attrs").path("pageId").asText(null);
                if (pid == null || pid.isBlank()) {
                    continue;
                }
                try {
                    out.add(UUID.fromString(pid.trim()));
                } catch (IllegalArgumentException ignored) {
                    // skip invalid UUID
                }
            }
        }
        JsonNode content = node.get("content");
        if (content != null && content.isArray()) {
            for (JsonNode child : content) {
                visitNode(child, out);
            }
        }
    }
}
