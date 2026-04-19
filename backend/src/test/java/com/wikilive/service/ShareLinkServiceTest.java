package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.wikilive.dto.PublicSharedPageResponse;
import com.wikilive.dto.ShareLinkCreateRequest;
import com.wikilive.dto.ShareLinkResponse;
import com.wikilive.model.ShareLink;
import com.wikilive.model.WikiPage;
import com.wikilive.repo.ShareLinkRepository;
import com.wikilive.repo.WikiPageRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class ShareLinkServiceTest {

    @Mock private ShareLinkRepository links;
    @Mock private WikiPageRepository pages;

    @InjectMocks private ShareLinkService service;

    /* ---------- create ---------- */

    @Test
    void createIssuesUrlSafeTokenAndPersistsMetadata() {
        UUID pageId = UUID.randomUUID();
        WikiPage page = page(pageId, "Hello");
        when(pages.findById(pageId)).thenReturn(Optional.of(page));
        when(links.findByPageIdOrderByCreatedAtDesc(pageId)).thenReturn(List.of());
        when(links.save(any(ShareLink.class))).thenAnswer(inv -> inv.getArgument(0));

        ShareLinkResponse resp = service.create(
                pageId,
                new ShareLinkCreateRequest("Для жюри", "Вадим", null));

        assertThat(resp.pageId()).isEqualTo(pageId);
        assertThat(resp.token()).matches("^[A-Za-z0-9_-]{16,}$");
        assertThat(resp.name()).isEqualTo("Для жюри");
        assertThat(resp.createdBy()).isEqualTo("Вадим");
        assertThat(resp.expiresAt()).isNull();
        assertThat(resp.revokedAt()).isNull();
        assertThat(resp.active()).isTrue();

        ArgumentCaptor<ShareLink> captor = ArgumentCaptor.forClass(ShareLink.class);
        verify(links).save(captor.capture());
        ShareLink saved = captor.getValue();
        assertThat(saved.getPageId()).isEqualTo(pageId);
        assertThat(saved.getToken()).isEqualTo(resp.token());
    }

    @Test
    void createIssuesUniqueTokensAcrossCalls() {
        UUID pageId = UUID.randomUUID();
        when(pages.findById(pageId)).thenReturn(Optional.of(page(pageId, "P")));
        when(links.findByPageIdOrderByCreatedAtDesc(pageId)).thenReturn(List.of());
        when(links.save(any(ShareLink.class))).thenAnswer(inv -> inv.getArgument(0));

        ShareLinkResponse a = service.create(pageId, null);
        ShareLinkResponse b = service.create(pageId, null);

        assertThat(a.token()).isNotEqualTo(b.token());
    }

    @Test
    void createRejectsPastExpiry() {
        UUID pageId = UUID.randomUUID();
        when(pages.findById(pageId)).thenReturn(Optional.of(page(pageId, "P")));
        when(links.findByPageIdOrderByCreatedAtDesc(pageId)).thenReturn(List.of());

        Instant past = Instant.now().minus(1, ChronoUnit.MINUTES);
        assertThatThrownBy(() -> service.create(pageId, new ShareLinkCreateRequest(null, null, past)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("expiresAt");
        verify(links, never()).save(any());
    }

    @Test
    void createRejectsMissingPage() {
        UUID pageId = UUID.randomUUID();
        when(pages.findById(pageId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.create(pageId, null))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void createTrimsBlankNameToNull() {
        UUID pageId = UUID.randomUUID();
        when(pages.findById(pageId)).thenReturn(Optional.of(page(pageId, "P")));
        when(links.findByPageIdOrderByCreatedAtDesc(pageId)).thenReturn(List.of());
        when(links.save(any(ShareLink.class))).thenAnswer(inv -> inv.getArgument(0));

        ShareLinkResponse resp = service.create(
                pageId,
                new ShareLinkCreateRequest("   ", "   ", null));

        assertThat(resp.name()).isNull();
        assertThat(resp.createdBy()).isNull();
    }

    /* ---------- revoke ---------- */

    @Test
    void revokeMarksLinkInactive() {
        UUID pageId = UUID.randomUUID();
        ShareLink link = shareLink(UUID.randomUUID(), pageId, "tok", null, null);
        when(links.findByToken("tok")).thenReturn(Optional.of(link));
        when(links.save(any(ShareLink.class))).thenAnswer(inv -> inv.getArgument(0));

        service.revoke(pageId, "tok");

        assertThat(link.getRevokedAt()).isNotNull();
        assertThat(link.isActive(Instant.now())).isFalse();
    }

    @Test
    void revokeRejectsCrossPageTokenAs404() {
        UUID pageA = UUID.randomUUID();
        UUID pageB = UUID.randomUUID();
        ShareLink link = shareLink(UUID.randomUUID(), pageA, "tok", null, null);
        when(links.findByToken("tok")).thenReturn(Optional.of(link));

        assertThatThrownBy(() -> service.revoke(pageB, "tok"))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        verify(links, never()).save(any());
    }

    @Test
    void revokeIsIdempotentOnAlreadyRevoked() {
        UUID pageId = UUID.randomUUID();
        Instant revokedAt = Instant.now().minus(1, ChronoUnit.MINUTES);
        ShareLink link = shareLink(UUID.randomUUID(), pageId, "tok", null, revokedAt);
        when(links.findByToken("tok")).thenReturn(Optional.of(link));

        service.revoke(pageId, "tok");

        assertThat(link.getRevokedAt()).isEqualTo(revokedAt);
        verify(links, never()).save(any());
    }

    /* ---------- resolve public ---------- */

    @Test
    void resolvePublicReturnsMinimalPayloadForActiveLink() {
        UUID pageId = UUID.randomUUID();
        WikiPage page = page(pageId, "Public page");
        ShareLink link = shareLink(UUID.randomUUID(), pageId, "tok", null, null);
        link.setName("для Q&A");
        link.setCreatedBy("Вадим");
        when(links.findByToken("tok")).thenReturn(Optional.of(link));
        when(pages.findById(pageId)).thenReturn(Optional.of(page));

        PublicSharedPageResponse resp = service.resolvePublic("tok");

        assertThat(resp.pageId()).isEqualTo(pageId);
        assertThat(resp.title()).isEqualTo("Public page");
        assertThat(resp.content()).isNotBlank();
        assertThat(resp.sharedBy()).isEqualTo("Вадим");
        assertThat(resp.shareName()).isEqualTo("для Q&A");
    }

    @Test
    void resolvePublicReturns410ForRevoked() {
        UUID pageId = UUID.randomUUID();
        ShareLink link = shareLink(UUID.randomUUID(), pageId, "tok", null, Instant.now());
        when(links.findByToken("tok")).thenReturn(Optional.of(link));

        assertThatThrownBy(() -> service.resolvePublic("tok"))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.GONE);
    }

    @Test
    void resolvePublicReturns410ForExpired() {
        UUID pageId = UUID.randomUUID();
        ShareLink link = shareLink(UUID.randomUUID(), pageId, "tok",
                Instant.now().minus(1, ChronoUnit.MINUTES), null);
        when(links.findByToken("tok")).thenReturn(Optional.of(link));

        assertThatThrownBy(() -> service.resolvePublic("tok"))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.GONE);
    }

    @Test
    void resolvePublicReturns404ForUnknownToken() {
        when(links.findByToken("nope")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.resolvePublic("nope"))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void resolvePublicReturns404WhenPageDeletedAfterLink() {
        UUID pageId = UUID.randomUUID();
        ShareLink link = shareLink(UUID.randomUUID(), pageId, "tok", null, null);
        when(links.findByToken("tok")).thenReturn(Optional.of(link));
        when(pages.findById(pageId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.resolvePublic("tok"))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
    }

    /* ---------- listForPage ---------- */

    @Test
    void listForPageMapsActiveFlag() {
        UUID pageId = UUID.randomUUID();
        when(pages.existsById(pageId)).thenReturn(true);
        ShareLink active = shareLink(UUID.randomUUID(), pageId, "a", null, null);
        ShareLink revoked = shareLink(UUID.randomUUID(), pageId, "b", null, Instant.now());
        ShareLink expired = shareLink(UUID.randomUUID(), pageId, "c",
                Instant.now().minus(1, ChronoUnit.MINUTES), null);
        when(links.findByPageIdOrderByCreatedAtDesc(pageId))
                .thenReturn(List.of(active, revoked, expired));

        List<ShareLinkResponse> list = service.listForPage(pageId);

        assertThat(list).hasSize(3);
        assertThat(list.get(0).token()).isEqualTo("a");
        assertThat(list.get(0).active()).isTrue();
        assertThat(list.get(1).active()).isFalse();
        assertThat(list.get(2).active()).isFalse();
    }

    /* ---------- helpers ---------- */

    private static WikiPage page(UUID id, String title) {
        WikiPage p = new WikiPage();
        p.setId(id);
        p.setTitle(title);
        p.setContent("{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"hi\"}]}]}");
        p.setRevision(1);
        p.setCreatedAt(Instant.now().minus(1, ChronoUnit.HOURS));
        p.setUpdatedAt(Instant.now());
        return p;
    }

    private static ShareLink shareLink(UUID id, UUID pageId, String token,
                                       Instant expiresAt, Instant revokedAt) {
        ShareLink l = new ShareLink();
        l.setId(id);
        l.setPageId(pageId);
        l.setToken(token);
        l.setCreatedAt(Instant.now().minus(10, ChronoUnit.MINUTES));
        l.setExpiresAt(expiresAt);
        l.setRevokedAt(revokedAt);
        return l;
    }
}
