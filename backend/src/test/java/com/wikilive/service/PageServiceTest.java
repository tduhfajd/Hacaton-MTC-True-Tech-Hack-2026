package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.wikilive.dto.PageUpdateRequest;
import com.wikilive.model.PageVersion;
import com.wikilive.model.WikiPage;
import com.wikilive.repo.PageLinkRepository;
import com.wikilive.repo.PageVersionRepository;
import com.wikilive.repo.WikiPageRepository;
import java.time.Instant;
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
class PageServiceTest {

    @Mock
    private WikiPageRepository pages;

    @Mock
    private PageLinkRepository pageLinks;

    @Mock
    private PageVersionRepository versions;

    @Mock
    private LinkIndexService linkIndex;

    @Mock
    private com.wikilive.repo.CommentRepository comments;

    @Mock
    private com.wikilive.repo.CollabStateRepository collabStates;

    @Mock
    private com.wikilive.repo.ShareLinkRepository shareLinks;

    @InjectMocks
    private PageService service;

    @Test
    void updateRejectsRevisionConflictWithoutSideEffects() {
        UUID pageId = UUID.randomUUID();
        WikiPage page = page(pageId, "Old", "{\"type\":\"doc\"}", 5);
        when(pages.findById(pageId)).thenReturn(Optional.of(page));

        assertThatThrownBy(() -> service.update(pageId, new PageUpdateRequest("New", "{\"type\":\"doc\"}", 4, "vadim")))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.CONFLICT));

        verify(pages, never()).save(any(WikiPage.class));
        verify(versions, never()).save(any(PageVersion.class));
        verify(linkIndex, never()).reindexOutgoing(any(UUID.class), any(String.class));
    }

    @Test
    void updatePersistsNewVersionAndReindexesLinks() {
        UUID pageId = UUID.randomUUID();
        String content = "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"Hello\"}]}]}";
        WikiPage page = page(pageId, "Old", "{\"type\":\"doc\"}", 2);
        when(pages.findById(pageId)).thenReturn(Optional.of(page));
        when(pages.save(any(WikiPage.class))).thenAnswer(inv -> inv.getArgument(0));
        when(versions.save(any(PageVersion.class))).thenAnswer(inv -> inv.getArgument(0));

        var response = service.update(pageId, new PageUpdateRequest("New", content, 2, "vadim"));

        assertThat(response.title()).isEqualTo("New");
        assertThat(response.revision()).isEqualTo(3);
        verify(linkIndex).reindexOutgoing(pageId, content);

        ArgumentCaptor<PageVersion> versionCaptor = ArgumentCaptor.forClass(PageVersion.class);
        verify(versions).save(versionCaptor.capture());
        PageVersion savedVersion = versionCaptor.getValue();
        assertThat(savedVersion.getPageId()).isEqualTo(pageId);
        assertThat(savedVersion.getRevision()).isEqualTo(3);
        assertThat(savedVersion.getAuthor()).isEqualTo("vadim");
        assertThat(savedVersion.getContent()).isEqualTo(content);
    }

    @Test
    void restoreVersionCreatesFreshSnapshotAndReindexes() {
        UUID pageId = UUID.randomUUID();
        WikiPage page = page(pageId, "Current", "{\"type\":\"doc\"}", 7);
        PageVersion version = new PageVersion();
        version.setPageId(pageId);
        version.setTitle("Restored");
        version.setContent("{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"Restored\"}]}]}");
        version.setRevision(4);

        when(pages.findById(pageId)).thenReturn(Optional.of(page));
        when(versions.findByPageIdAndRevision(pageId, 4)).thenReturn(Optional.of(version));
        when(pages.save(any(WikiPage.class))).thenAnswer(inv -> inv.getArgument(0));
        when(versions.save(any(PageVersion.class))).thenAnswer(inv -> inv.getArgument(0));

        var response = service.restoreVersion(pageId, 4);

        assertThat(response.title()).isEqualTo("Restored");
        assertThat(response.revision()).isEqualTo(8);
        verify(linkIndex).reindexOutgoing(pageId, version.getContent());

        ArgumentCaptor<PageVersion> versionCaptor = ArgumentCaptor.forClass(PageVersion.class);
        verify(versions).save(versionCaptor.capture());
        assertThat(versionCaptor.getValue().getRevision()).isEqualTo(8);
        assertThat(versionCaptor.getValue().getTitle()).isEqualTo("Restored");
    }

    private static WikiPage page(UUID id, String title, String content, int revision) {
        WikiPage page = new WikiPage();
        page.setId(id);
        page.setTitle(title);
        page.setContent(content);
        page.setRevision(revision);
        page.setCreatedAt(Instant.now());
        page.setUpdatedAt(Instant.now());
        return page;
    }
}
