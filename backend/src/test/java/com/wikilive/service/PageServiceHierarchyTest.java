package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.wikilive.dto.PageCreateRequest;
import com.wikilive.dto.PageMoveRequest;
import com.wikilive.model.WikiPage;
import com.wikilive.repo.CollabStateRepository;
import com.wikilive.repo.CommentRepository;
import com.wikilive.repo.PageLinkRepository;
import com.wikilive.repo.PageVersionRepository;
import com.wikilive.repo.WikiPageRepository;
import java.time.Instant;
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
class PageServiceHierarchyTest {

    @Mock private WikiPageRepository pages;
    @Mock private PageLinkRepository pageLinks;
    @Mock private PageVersionRepository versions;
    @Mock private LinkIndexService linkIndex;
    @Mock private CommentRepository comments;
    @Mock private CollabStateRepository collabStates;
    @Mock private com.wikilive.repo.ShareLinkRepository shareLinks;

    @InjectMocks private PageService service;

    @Test
    void createAssignsSortIndexAboveExistingSiblings() {
        UUID parentId = UUID.randomUUID();
        WikiPage sibling1 = page(UUID.randomUUID(), "S1", parentId, 1000.0);
        WikiPage sibling2 = page(UUID.randomUUID(), "S2", parentId, 2500.0);

        when(pages.existsById(parentId)).thenReturn(true);
        when(pages.findSiblings(parentId)).thenReturn(List.of(sibling1, sibling2));
        when(pages.save(any(WikiPage.class))).thenAnswer(inv -> inv.getArgument(0));

        service.create(new PageCreateRequest("Child", null, parentId));

        ArgumentCaptor<WikiPage> captor = ArgumentCaptor.forClass(WikiPage.class);
        verify(pages).save(captor.capture());
        WikiPage saved = captor.getValue();
        assertThat(saved.getParentId()).isEqualTo(parentId);
        assertThat(saved.getSortIndex()).isEqualTo(3500.0);
    }

    @Test
    void createRejectsUnknownParent() {
        UUID parentId = UUID.randomUUID();
        when(pages.existsById(parentId)).thenReturn(false);

        assertThatThrownBy(() -> service.create(new PageCreateRequest("X", null, parentId)))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.BAD_REQUEST));

        verify(pages, never()).save(any(WikiPage.class));
    }

    @Test
    void moveToFrontUsesSortIndexBelowFirstSibling() {
        UUID pageId = UUID.randomUUID();
        UUID targetParentId = UUID.randomUUID();
        WikiPage movingPage = page(pageId, "Mover", null, 5000.0);
        WikiPage firstSibling = page(UUID.randomUUID(), "First", targetParentId, 1000.0);
        WikiPage secondSibling = page(UUID.randomUUID(), "Second", targetParentId, 2000.0);

        when(pages.findById(pageId)).thenReturn(Optional.of(movingPage));
        when(pages.existsById(targetParentId)).thenReturn(true);
        // cycle check walks from targetParentId upwards; return a root node.
        when(pages.findById(targetParentId)).thenReturn(Optional.of(
                page(targetParentId, "Root", null, 0.0)));
        when(pages.findSiblings(targetParentId)).thenReturn(List.of(firstSibling, secondSibling));
        when(pages.save(any(WikiPage.class))).thenAnswer(inv -> inv.getArgument(0));

        var response = service.move(pageId, new PageMoveRequest(targetParentId, null));

        assertThat(response.parentId()).isEqualTo(targetParentId);
        assertThat(response.sortIndex()).isEqualTo(0.0);
    }

    @Test
    void moveAfterSiblingInterpolatesSortIndex() {
        UUID pageId = UUID.randomUUID();
        UUID parent = UUID.randomUUID();
        UUID afterId = UUID.randomUUID();
        WikiPage movingPage = page(pageId, "Move", null, 10.0);
        WikiPage after = page(afterId, "After", parent, 1000.0);
        WikiPage next = page(UUID.randomUUID(), "Next", parent, 2000.0);

        when(pages.findById(pageId)).thenReturn(Optional.of(movingPage));
        when(pages.existsById(parent)).thenReturn(true);
        when(pages.findById(parent)).thenReturn(Optional.of(page(parent, "Root", null, 0.0)));
        when(pages.findSiblings(parent)).thenReturn(List.of(after, next));
        when(pages.save(any(WikiPage.class))).thenAnswer(inv -> inv.getArgument(0));

        var response = service.move(pageId, new PageMoveRequest(parent, afterId));

        // Halfway between 1000 and 2000.
        assertThat(response.sortIndex()).isEqualTo(1500.0);
    }

    @Test
    void moveRejectsCycle() {
        UUID rootId = UUID.randomUUID();
        UUID childId = UUID.randomUUID();
        WikiPage root = page(rootId, "Root", null, 1000.0);
        WikiPage child = page(childId, "Child", rootId, 1000.0);

        when(pages.findById(rootId)).thenReturn(Optional.of(root));
        when(pages.existsById(childId)).thenReturn(true);
        // walking up from childId → rootId should find rootId (cycle).
        when(pages.findById(childId)).thenReturn(Optional.of(child));

        assertThatThrownBy(() -> service.move(rootId, new PageMoveRequest(childId, null)))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.BAD_REQUEST));

        verify(pages, never()).save(any(WikiPage.class));
    }

    @Test
    void moveRejectsSelfAsParent() {
        UUID id = UUID.randomUUID();
        when(pages.findById(id)).thenReturn(Optional.of(page(id, "X", null, 1.0)));

        assertThatThrownBy(() -> service.move(id, new PageMoveRequest(id, null)))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.BAD_REQUEST));
    }

    @Test
    void deleteRemovesSubtreeBottomUp() {
        UUID rootId = UUID.randomUUID();
        UUID childId = UUID.randomUUID();
        UUID grandchildId = UUID.randomUUID();

        when(pages.existsById(rootId)).thenReturn(true);
        when(pages.findByParentId(rootId)).thenReturn(List.of(page(childId, "C", rootId, 1.0)));
        when(pages.findByParentId(childId)).thenReturn(List.of(page(grandchildId, "GC", childId, 1.0)));
        when(pages.findByParentId(grandchildId)).thenReturn(List.of());

        service.delete(rootId);

        // All three ids should be deleted; order matters (deepest first).
        ArgumentCaptor<UUID> deleted = ArgumentCaptor.forClass(UUID.class);
        verify(pages, org.mockito.Mockito.times(3)).deleteById(deleted.capture());
        List<UUID> deletionOrder = deleted.getAllValues();
        assertThat(deletionOrder).containsExactly(grandchildId, childId, rootId);
    }

    private static WikiPage page(UUID id, String title, UUID parentId, double sortIndex) {
        WikiPage p = new WikiPage();
        p.setId(id);
        p.setTitle(title);
        p.setContent("{\"type\":\"doc\"}");
        p.setRevision(1);
        p.setCreatedAt(Instant.now());
        p.setUpdatedAt(Instant.now());
        p.setParentId(parentId);
        p.setSortIndex(sortIndex);
        return p;
    }
}
