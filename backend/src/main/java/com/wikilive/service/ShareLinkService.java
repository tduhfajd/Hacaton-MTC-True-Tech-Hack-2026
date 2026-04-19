package com.wikilive.service;

import com.wikilive.dto.PublicSharedPageResponse;
import com.wikilive.dto.ShareLinkCreateRequest;
import com.wikilive.dto.ShareLinkResponse;
import com.wikilive.model.ShareLink;
import com.wikilive.model.WikiPage;
import com.wikilive.repo.ShareLinkRepository;
import com.wikilive.repo.WikiPageRepository;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Public read-only sharing of pages.
 *
 * <p>Owner-side operations (create / list / revoke) use page UUIDs, so they
 * stay behind the normal API surface. The public resolver operates on a
 * separate {@code /api/share/{token}} endpoint so that share tokens never
 * flow alongside page IDs.</p>
 */
@Service
public class ShareLinkService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    /** 128 bits of entropy. Produces 22 URL-safe characters; trivial to paste. */
    private static final int TOKEN_BYTES = 16;
    /** Hard safety cap to keep old/dead links from piling up per page. */
    private static final int MAX_LINKS_PER_PAGE = 50;

    private final ShareLinkRepository links;
    private final WikiPageRepository pages;

    public ShareLinkService(ShareLinkRepository links, WikiPageRepository pages) {
        this.links = links;
        this.pages = pages;
    }

    @Transactional
    public ShareLinkResponse create(UUID pageId, ShareLinkCreateRequest req) {
        WikiPage page = pages.findById(pageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "page not found"));

        List<ShareLink> existing = links.findByPageIdOrderByCreatedAtDesc(pageId);
        if (existing.size() >= MAX_LINKS_PER_PAGE) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "too many share links for page; revoke old ones first"
            );
        }

        Instant now = Instant.now();
        if (req != null && req.expiresAt() != null && !req.expiresAt().isAfter(now)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "expiresAt must be in the future"
            );
        }

        ShareLink link = new ShareLink();
        link.setPageId(page.getId());
        link.setToken(generateToken());
        if (req != null) {
            link.setName(trimToNull(req.name(), 200));
            link.setCreatedBy(trimToNull(req.createdBy(), 100));
            link.setExpiresAt(req.expiresAt());
        }
        ShareLink saved = links.save(link);
        return ShareLinkResponse.from(saved, now);
    }

    @Transactional(readOnly = true)
    public List<ShareLinkResponse> listForPage(UUID pageId) {
        if (!pages.existsById(pageId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "page not found");
        }
        Instant now = Instant.now();
        return links.findByPageIdOrderByCreatedAtDesc(pageId).stream()
                .map(l -> ShareLinkResponse.from(l, now))
                .toList();
    }

    @Transactional
    public void revoke(UUID pageId, String token) {
        ShareLink link = links.findByToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "link not found"));
        if (!link.getPageId().equals(pageId)) {
            // Token does exist, but not on this page — pretend it does not exist to
            // avoid leaking token/page associations across requests.
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "link not found");
        }
        if (link.getRevokedAt() == null) {
            link.setRevokedAt(Instant.now());
            links.save(link);
        }
    }

    /**
     * Public resolver for anonymous share viewers.
     *
     * <ul>
     *   <li>404 — token has never existed</li>
     *   <li>410 — token existed but is revoked or expired</li>
     *   <li>404 — page was deleted after the link was issued (treat link as gone)</li>
     * </ul>
     */
    @Transactional(readOnly = true)
    public PublicSharedPageResponse resolvePublic(String token) {
        ShareLink link = links.findByToken(token).orElse(null);
        if (link == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "link not found");
        }
        Instant now = Instant.now();
        if (!link.isActive(now)) {
            throw new ResponseStatusException(HttpStatus.GONE, "link is no longer active");
        }
        WikiPage page = pages.findById(link.getPageId()).orElse(null);
        if (page == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "page not found");
        }
        return new PublicSharedPageResponse(
                page.getId(),
                page.getTitle(),
                page.getIcon(),
                page.getCoverType(),
                page.getCoverValue(),
                page.getContent(),
                page.getRevision(),
                page.getUpdatedAt(),
                link.getCreatedBy(),
                link.getName(),
                link.getCreatedAt(),
                link.getExpiresAt()
        );
    }

    private static String generateToken() {
        byte[] buf = new byte[TOKEN_BYTES];
        RANDOM.nextBytes(buf);
        return B64.encodeToString(buf);
    }

    private static String trimToNull(String s, int max) {
        if (s == null) return null;
        String trimmed = s.strip();
        if (trimmed.isEmpty()) return null;
        return trimmed.length() > max ? trimmed.substring(0, max) : trimmed;
    }
}
