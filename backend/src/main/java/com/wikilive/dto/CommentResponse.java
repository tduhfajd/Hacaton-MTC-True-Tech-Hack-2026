package com.wikilive.dto;

import com.wikilive.model.Comment;
import java.time.Instant;
import java.util.UUID;

public record CommentResponse(
        UUID id,
        UUID pageId,
        String content,
        Integer rangeFrom,
        Integer rangeTo,
        boolean resolved,
        String author,
        Instant createdAt,
        Instant updatedAt
) {
    public static CommentResponse from(Comment c) {
        return new CommentResponse(
                c.getId(), c.getPageId(), c.getContent(),
                c.getRangeFrom(), c.getRangeTo(), c.isResolved(),
                c.getAuthor(), c.getCreatedAt(), c.getUpdatedAt());
    }
}
