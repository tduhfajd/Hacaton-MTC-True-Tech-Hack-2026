package com.wikilive.dto;

public record CommentRequest(
        String content,
        Integer rangeFrom,
        Integer rangeTo,
        String author
) {}
