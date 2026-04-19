package com.wikilive.controller;

import com.wikilive.dto.GraphResponse;
import com.wikilive.dto.PageCreateRequest;
import com.wikilive.dto.PageMetaRequest;
import com.wikilive.dto.PageMoveRequest;
import com.wikilive.dto.PageResponse;
import com.wikilive.dto.PageSummaryResponse;
import com.wikilive.dto.PageUpdateRequest;
import com.wikilive.dto.VersionDetailResponse;
import com.wikilive.dto.VersionSummaryResponse;
import com.wikilive.service.PageService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;


@RestController
@RequestMapping("/api")
public class PageController {

    private final PageService pageService;

    public PageController(PageService pageService) {
        this.pageService = pageService;
    }

    /* ---- Pages CRUD ---- */

    @GetMapping("/pages")
    public Object list(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false, defaultValue = "30") int size) {
        if (page == null) {
            return pageService.list();
        }
        var result = pageService.listPaged(page, size);
        return Map.of(
            "content", result.getContent(),
            "totalElements", result.getTotalElements(),
            "totalPages", result.getTotalPages(),
            "page", result.getNumber(),
            "size", result.getSize(),
            "last", result.isLast()
        );
    }

    @GetMapping("/pages/tree")
    public List<PageSummaryResponse> tree() {
        return pageService.tree();
    }

    @GetMapping("/pages/{id}/backlinks")
    public List<PageSummaryResponse> backlinks(@PathVariable UUID id) {
        return pageService.backlinks(id);
    }

    @GetMapping("/pages/{id}")
    public PageResponse get(@PathVariable UUID id) {
        return pageService.get(id);
    }

    @PostMapping("/pages")
    public PageResponse create(@Valid @RequestBody PageCreateRequest body) {
        return pageService.create(body);
    }

    @PutMapping("/pages/{id}")
    public PageResponse update(@PathVariable UUID id, @Valid @RequestBody PageUpdateRequest body) {
        return pageService.update(id, body);
    }

    @DeleteMapping("/pages/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        pageService.delete(id);
    }

    @PatchMapping("/pages/{id}/meta")
    public PageResponse updateMeta(@PathVariable UUID id, @RequestBody PageMetaRequest body) {
        return pageService.updateMeta(id, body);
    }

    @PatchMapping("/pages/{id}/move")
    public PageResponse move(@PathVariable UUID id, @RequestBody PageMoveRequest body) {
        return pageService.move(id, body);
    }

    /* ---- Versions ---- */

    @GetMapping("/pages/{id}/versions")
    public List<VersionSummaryResponse> listVersions(@PathVariable UUID id) {
        return pageService.listVersions(id);
    }

    @GetMapping("/pages/{id}/versions/{revision}")
    public VersionDetailResponse getVersion(@PathVariable UUID id, @PathVariable int revision) {
        return pageService.getVersion(id, revision);
    }

    @PostMapping("/pages/{id}/versions/{revision}/restore")
    public PageResponse restoreVersion(@PathVariable UUID id, @PathVariable int revision) {
        return pageService.restoreVersion(id, revision);
    }

    /* ---- Graph ---- */

    @GetMapping("/graph")
    public GraphResponse graph() {
        return pageService.graph();
    }
}
