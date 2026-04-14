package com.wikilive.service;

import com.wikilive.dto.GraphResponse;
import com.wikilive.dto.PageCreateRequest;
import com.wikilive.dto.PageResponse;
import com.wikilive.dto.PageSummaryResponse;
import com.wikilive.dto.PageUpdateRequest;
import com.wikilive.dto.VersionDetailResponse;
import com.wikilive.dto.VersionSummaryResponse;
import com.wikilive.model.PageLink;
import com.wikilive.model.PageVersion;
import com.wikilive.model.WikiPage;
import com.wikilive.repo.CollabStateRepository;
import com.wikilive.repo.PageLinkRepository;
import com.wikilive.repo.PageVersionRepository;
import com.wikilive.repo.WikiPageRepository;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PageService {

    private static final String DEFAULT_DOC = "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\"}]}";

    private final WikiPageRepository pages;
    private final PageLinkRepository pageLinks;
    private final PageVersionRepository versions;
    private final LinkIndexService linkIndex;
    private final com.wikilive.repo.CommentRepository comments;
    private final CollabStateRepository collabStates;

    public PageService(WikiPageRepository pages, PageLinkRepository pageLinks,
                       PageVersionRepository versions, LinkIndexService linkIndex,
                       com.wikilive.repo.CommentRepository comments,
                       CollabStateRepository collabStates) {
        this.pages = pages;
        this.pageLinks = pageLinks;
        this.versions = versions;
        this.linkIndex = linkIndex;
        this.comments = comments;
        this.collabStates = collabStates;
    }

    @Transactional(readOnly = true)
    public List<PageSummaryResponse> list() {
        return pages.findAllByOrderByUpdatedAtDesc().stream().map(PageSummaryResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public org.springframework.data.domain.Page<PageSummaryResponse> listPaged(int page, int size) {
        var pageable = org.springframework.data.domain.PageRequest.of(page, size);
        return pages.findAllByOrderByUpdatedAtDesc(pageable).map(PageSummaryResponse::from);
    }

    @Transactional(readOnly = true)
    public PageResponse get(UUID id) {
        return pages.findById(id).map(PageResponse::from).orElseThrow(() -> notFound(id));
    }

    @Transactional(readOnly = true)
    public List<PageSummaryResponse> backlinks(UUID id) {
        if (!pages.existsById(id)) {
            throw notFound(id);
        }
        return pageLinks.findSourcePagesLinkingTo(id).stream().map(PageSummaryResponse::from).toList();
    }

    @Transactional
    public PageResponse create(PageCreateRequest req) {
        WikiPage p = new WikiPage();
        p.setTitle(req.title() != null && !req.title().isBlank() ? req.title().trim() : "Без названия");
        p.setContent(req.content() != null && !req.content().isBlank() ? req.content() : DEFAULT_DOC);
        p.setRevision(1);
        WikiPage saved = pages.save(p);

        PageVersion ver = new PageVersion();
        ver.setPageId(saved.getId());
        ver.setTitle(saved.getTitle());
        ver.setContent(saved.getContent());
        ver.setRevision(1);
        ver.setAuthor(null);
        versions.save(ver);

        linkIndex.reindexOutgoing(saved.getId(), saved.getContent());
        return PageResponse.from(saved);
    }

    @Transactional
    public PageResponse update(UUID id, PageUpdateRequest req) {
        WikiPage p = pages.findById(id).orElseThrow(() -> notFound(id));

        String newTitle = (req.title() != null && !req.title().isBlank()) ? req.title().trim() : p.getTitle();
        boolean contentChanged = !p.getContent().equals(req.content());
        boolean titleChanged = !p.getTitle().equals(newTitle);

        if (!contentChanged && !titleChanged) {
            return PageResponse.from(p);
        }

        if (p.getRevision() != req.expectedRevision()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Revision mismatch: expected " + req.expectedRevision() + ", actual " + p.getRevision());
        }

        p.setTitle(newTitle);
        p.setContent(req.content());
        p.setRevision(p.getRevision() + 1);
        WikiPage saved = pages.save(p);

        PageVersion ver = new PageVersion();
        ver.setPageId(saved.getId());
        ver.setTitle(saved.getTitle());
        ver.setContent(saved.getContent());
        ver.setRevision(saved.getRevision());
        ver.setAuthor(req.author());
        versions.save(ver);

        linkIndex.reindexOutgoing(saved.getId(), saved.getContent());
        return PageResponse.from(saved);
    }

    @Transactional
    public void delete(UUID id) {
        if (!pages.existsById(id)) throw notFound(id);
        comments.deleteAll(comments.findByPageIdOrderByCreatedAtDesc(id));
        pageLinks.deleteByFromPageId(id);
        versions.deleteAll(versions.findByPageIdOrderByRevisionDesc(id));
        collabStates.deleteById("wikilive-page-" + id);
        pages.deleteById(id);
    }

    @Transactional
    public PageResponse updateMeta(UUID id, com.wikilive.dto.PageMetaRequest req) {
        WikiPage p = pages.findById(id).orElseThrow(() -> notFound(id));
        if (req.title() != null && !req.title().isBlank()) p.setTitle(req.title().trim());
        if (req.icon() != null) p.setIcon(req.icon().isBlank() ? null : req.icon());
        if (req.coverType() != null) p.setCoverType(req.coverType().isBlank() ? null : req.coverType());
        if (req.coverValue() != null) p.setCoverValue(req.coverValue().isBlank() ? null : req.coverValue());
        if (req.favorite() != null) p.setFavorite(req.favorite());
        return PageResponse.from(pages.save(p));
    }

    /* ---- Versions ---- */

    @Transactional(readOnly = true)
    public List<VersionSummaryResponse> listVersions(UUID pageId) {
        if (!pages.existsById(pageId)) throw notFound(pageId);
        return versions.findByPageIdOrderByRevisionDesc(pageId)
                .stream().map(VersionSummaryResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public VersionDetailResponse getVersion(UUID pageId, int revision) {
        return versions.findByPageIdAndRevision(pageId, revision)
                .map(VersionDetailResponse::from)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Version rev " + revision + " not found for page " + pageId));
    }

    @Transactional
    public PageResponse restoreVersion(UUID pageId, int revision) {
        WikiPage p = pages.findById(pageId).orElseThrow(() -> notFound(pageId));
        PageVersion ver = versions.findByPageIdAndRevision(pageId, revision)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Version rev " + revision + " not found"));
        p.setTitle(ver.getTitle());
        p.setContent(ver.getContent());
        p.setRevision(p.getRevision() + 1);
        WikiPage saved = pages.save(p);

        PageVersion restoreVer = new PageVersion();
        restoreVer.setPageId(saved.getId());
        restoreVer.setTitle(saved.getTitle());
        restoreVer.setContent(saved.getContent());
        restoreVer.setRevision(saved.getRevision());
        versions.save(restoreVer);

        linkIndex.reindexOutgoing(saved.getId(), saved.getContent());
        collabStates.deleteById("wikilive-page-" + saved.getId());
        return PageResponse.from(saved);
    }

    /* ---- Graph ---- */

    @Transactional(readOnly = true)
    public GraphResponse graph() {
        List<WikiPage> allPages = pages.findAllByOrderByUpdatedAtDesc();
        List<PageLink> allLinks = pageLinks.findAll();

        Map<UUID, Integer> linkCounts = new HashMap<>();
        List<GraphResponse.GraphEdge> edges = new ArrayList<>();
        for (PageLink link : allLinks) {
            edges.add(new GraphResponse.GraphEdge(link.getFromPageId(), link.getToPageId()));
            linkCounts.merge(link.getFromPageId(), 1, Integer::sum);
            linkCounts.merge(link.getToPageId(), 1, Integer::sum);
        }

        List<GraphResponse.GraphNode> nodes = allPages.stream()
                .map(p -> new GraphResponse.GraphNode(p.getId(), p.getTitle(),
                        linkCounts.getOrDefault(p.getId(), 0)))
                .toList();

        return new GraphResponse(nodes, edges);
    }

    private static ResponseStatusException notFound(UUID id) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Page not found: " + id);
    }
}
