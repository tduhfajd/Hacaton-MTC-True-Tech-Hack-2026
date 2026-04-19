package com.wikilive.controller;

import com.wikilive.dto.PublicSharedPageResponse;
import com.wikilive.dto.ShareLinkCreateRequest;
import com.wikilive.dto.ShareLinkResponse;
import com.wikilive.service.ShareLinkService;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Share-link endpoints.
 *
 * <p>Owner-side endpoints live under {@code /api/pages/{id}/shares} and reuse
 * the same "authenticated" surface as the rest of the page API (there is no
 * auth in this hackathon build — the surface is protected at the network
 * layer only). The public resolver intentionally lives under a separate
 * {@code /api/share/{token}} path so share tokens never travel alongside
 * page UUIDs.</p>
 */
@RestController
@RequestMapping("/api")
public class ShareController {

    private final ShareLinkService shares;

    public ShareController(ShareLinkService shares) {
        this.shares = shares;
    }

    /* ---- Owner-side ---- */

    @PostMapping("/pages/{pageId}/shares")
    public ShareLinkResponse create(
            @PathVariable UUID pageId,
            @RequestBody(required = false) ShareLinkCreateRequest body) {
        return shares.create(pageId, body);
    }

    @GetMapping("/pages/{pageId}/shares")
    public List<ShareLinkResponse> list(@PathVariable UUID pageId) {
        return shares.listForPage(pageId);
    }

    @DeleteMapping("/pages/{pageId}/shares/{token}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@PathVariable UUID pageId, @PathVariable String token) {
        shares.revoke(pageId, token);
    }

    /* ---- Public (no auth) ---- */

    @GetMapping("/share/{token}")
    public PublicSharedPageResponse resolve(@PathVariable String token) {
        return shares.resolvePublic(token);
    }
}
