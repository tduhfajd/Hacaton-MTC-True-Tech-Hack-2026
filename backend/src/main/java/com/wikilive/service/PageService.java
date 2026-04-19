package com.wikilive.service;

import com.wikilive.dto.GraphResponse;
import com.wikilive.dto.PageCreateRequest;
import com.wikilive.dto.PageMoveRequest;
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
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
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
    private final com.wikilive.repo.ShareLinkRepository shareLinks;

    public PageService(WikiPageRepository pages, PageLinkRepository pageLinks,
                       PageVersionRepository versions, LinkIndexService linkIndex,
                       com.wikilive.repo.CommentRepository comments,
                       CollabStateRepository collabStates,
                       com.wikilive.repo.ShareLinkRepository shareLinks) {
        this.pages = pages;
        this.pageLinks = pageLinks;
        this.versions = versions;
        this.linkIndex = linkIndex;
        this.comments = comments;
        this.collabStates = collabStates;
        this.shareLinks = shareLinks;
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

    /**
     * Flat projection of the page tree. Clients group by {@link PageSummaryResponse#parentId()}
     * and build the hierarchy on the UI side (one round-trip, any depth).
     */
    @Transactional(readOnly = true)
    public List<PageSummaryResponse> tree() {
        return pages.findAllForTree().stream().map(PageSummaryResponse::from).toList();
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
        UUID parentId = req.parentId();
        if (parentId != null && !pages.existsById(parentId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Parent page not found: " + parentId);
        }
        WikiPage p = new WikiPage();
        p.setTitle(req.title() != null && !req.title().isBlank() ? req.title().trim() : "Без названия");
        p.setContent(req.content() != null && !req.content().isBlank() ? req.content() : DEFAULT_DOC);
        p.setParentId(parentId);
        p.setSortIndex(nextSortIndexUnder(parentId));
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
        // Delete the whole subtree (deepest descendants first) so FK-like cleanup
        // for comments/versions/links/collab-state stays self-consistent.
        List<UUID> order = collectSubtreeIdsBottomUp(id);
        for (UUID pid : order) {
            comments.deleteAll(comments.findByPageIdOrderByCreatedAtDesc(pid));
            pageLinks.deleteByFromPageId(pid);
            versions.deleteAll(versions.findByPageIdOrderByRevisionDesc(pid));
            collabStates.deleteById("wikilive-page-" + pid);
            shareLinks.deleteByPageId(pid);
            pages.deleteById(pid);
        }
    }

    /**
     * Move a page under a new parent, optionally positioning it after a specific sibling.
     * Rejects cycles (a page cannot become a descendant of itself).
     */
    @Transactional
    public PageResponse move(UUID id, PageMoveRequest req) {
        WikiPage page = pages.findById(id).orElseThrow(() -> notFound(id));
        UUID newParentId = req.parentId();

        if (newParentId != null) {
            if (newParentId.equals(id)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Page cannot be its own parent");
            }
            if (!pages.existsById(newParentId)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Parent page not found: " + newParentId);
            }
            if (isDescendantOf(newParentId, id)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Cannot move a page under one of its own descendants");
            }
        }

        page.setParentId(newParentId);
        page.setSortIndex(computeSortIndexFor(newParentId, id, req.afterSiblingId()));
        return PageResponse.from(pages.save(page));
    }

    /* ---- Tree helpers ---- */

    private double nextSortIndexUnder(UUID parentId) {
        List<WikiPage> siblings = pages.findSiblings(parentId);
        double max = siblings.stream()
                .map(WikiPage::getSortIndex)
                .filter(Objects::nonNull)
                .mapToDouble(Double::doubleValue)
                .max()
                .orElse(0.0);
        return max + 1000.0;
    }

    private double computeSortIndexFor(UUID parentId, UUID movingId, UUID afterSiblingId) {
        // Build the sibling chain under the new parent, excluding the moving page itself.
        List<WikiPage> siblings = pages.findSiblings(parentId).stream()
                .filter(s -> !s.getId().equals(movingId))
                .toList();

        if (siblings.isEmpty()) {
            return 1000.0;
        }

        if (afterSiblingId == null) {
            double first = siblings.get(0).getSortIndex() != null
                    ? siblings.get(0).getSortIndex() : 0.0;
            return first - 1000.0;
        }

        for (int i = 0; i < siblings.size(); i++) {
            WikiPage prev = siblings.get(i);
            if (!prev.getId().equals(afterSiblingId)) {
                continue;
            }
            double prevIdx = prev.getSortIndex() != null ? prev.getSortIndex() : 0.0;
            if (i + 1 >= siblings.size()) {
                return prevIdx + 1000.0;
            }
            WikiPage next = siblings.get(i + 1);
            double nextIdx = next.getSortIndex() != null ? next.getSortIndex() : prevIdx + 2000.0;
            return (prevIdx + nextIdx) / 2.0;
        }

        throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "afterSiblingId " + afterSiblingId + " is not a child of the target parent");
    }

    /**
     * Returns true if {@code candidateDescendantId} is reachable by walking the
     * {@code parent_id} chain starting from {@code startId}. Used to detect
     * cycles when moving a page.
     */
    private boolean isDescendantOf(UUID startId, UUID candidateAncestorId) {
        Set<UUID> visited = new HashSet<>();
        UUID cursor = startId;
        while (cursor != null && visited.add(cursor)) {
            if (cursor.equals(candidateAncestorId)) {
                return true;
            }
            cursor = pages.findById(cursor).map(WikiPage::getParentId).orElse(null);
        }
        return false;
    }

    private List<UUID> collectSubtreeIdsBottomUp(UUID rootId) {
        List<UUID> result = new ArrayList<>();
        Deque<UUID> stack = new ArrayDeque<>();
        stack.push(rootId);
        Set<UUID> seen = new HashSet<>();
        while (!stack.isEmpty()) {
            UUID current = stack.pop();
            if (!seen.add(current)) continue;
            result.add(current);
            for (WikiPage child : pages.findByParentId(current)) {
                if (!seen.contains(child.getId())) {
                    stack.push(child.getId());
                }
            }
        }
        // result is root-first; reverse so we delete leaves before parents.
        java.util.Collections.reverse(result);
        return result;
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
