package com.wikilive.controller;

import com.wikilive.dto.CommentRequest;
import com.wikilive.dto.CommentResponse;
import com.wikilive.model.Comment;
import com.wikilive.repo.CommentRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/pages/{pageId}/comments")
public class CommentController {

    private final CommentRepository comments;

    public CommentController(CommentRepository comments) {
        this.comments = comments;
    }

    @GetMapping
    public List<CommentResponse> list(@PathVariable UUID pageId) {
        return comments.findByPageIdOrderByCreatedAtDesc(pageId)
                .stream().map(CommentResponse::from).toList();
    }

    @PostMapping
    public CommentResponse create(@PathVariable UUID pageId, @RequestBody CommentRequest req) {
        Comment c = new Comment();
        c.setPageId(pageId);
        c.setContent(req.content());
        c.setRangeFrom(req.rangeFrom());
        c.setRangeTo(req.rangeTo());
        c.setAuthor(req.author());
        return CommentResponse.from(comments.save(c));
    }

    @PutMapping("/{cid}")
    public CommentResponse update(@PathVariable UUID pageId, @PathVariable UUID cid,
                                  @RequestBody CommentRequest req) {
        Comment c = find(pageId, cid);
        c.setContent(req.content());
        return CommentResponse.from(comments.save(c));
    }

    @DeleteMapping("/{cid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID pageId, @PathVariable UUID cid) {
        comments.delete(find(pageId, cid));
    }

    @PatchMapping("/{cid}/resolve")
    public CommentResponse toggleResolve(@PathVariable UUID pageId, @PathVariable UUID cid) {
        Comment c = find(pageId, cid);
        c.setResolved(!c.isResolved());
        return CommentResponse.from(comments.save(c));
    }

    private Comment find(UUID pageId, UUID id) {
        return comments.findByIdAndPageId(id, pageId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Comment " + id + " not found on page " + pageId));
    }
}
