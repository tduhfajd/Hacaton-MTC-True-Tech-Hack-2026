package com.wikilive.controller;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.wikilive.model.Comment;
import com.wikilive.repo.CommentRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class CommentControllerTest {

    @Mock
    private CommentRepository comments;

    @InjectMocks
    private CommentController controller;

    @Test
    void deleteRejectsCommentFromAnotherPage() {
        UUID pageId = UUID.randomUUID();
        UUID commentId = UUID.randomUUID();

        when(comments.findByIdAndPageId(commentId, pageId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> controller.delete(pageId, commentId))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);

        verify(comments, never()).deleteById(commentId);
        verify(comments, never()).delete(org.mockito.ArgumentMatchers.any(Comment.class));
    }

    @Test
    void toggleResolveUsesScopedLookup() {
        UUID pageId = UUID.randomUUID();
        UUID commentId = UUID.randomUUID();
        Comment comment = new Comment();
        comment.setId(commentId);
        comment.setPageId(pageId);
        comment.setResolved(false);

        when(comments.findByIdAndPageId(commentId, pageId)).thenReturn(Optional.of(comment));
        when(comments.save(comment)).thenReturn(comment);

        controller.toggleResolve(pageId, commentId);

        verify(comments).findByIdAndPageId(commentId, pageId);
        verify(comments).save(comment);
    }
}
