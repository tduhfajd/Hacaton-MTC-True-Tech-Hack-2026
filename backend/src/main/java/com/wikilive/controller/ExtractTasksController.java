package com.wikilive.controller;

import com.wikilive.dto.ExtractTasksRequest;
import com.wikilive.dto.ExtractTasksResponse;
import com.wikilive.service.ExtractTasksService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Natural-language action-item extractor. Always returns {@code 200 OK} with
 * {@code ok=true|false} in the payload so the UI can render the failure inline next to the
 * modal (same pattern used by {@code /ask-table}).
 */
@RestController
@RequestMapping("/api/ai")
public class ExtractTasksController {

    private final ExtractTasksService service;

    public ExtractTasksController(ExtractTasksService service) {
        this.service = service;
    }

    @PostMapping("/extract-tasks")
    public ExtractTasksResponse extract(@RequestBody ExtractTasksRequest req) {
        return service.extract(req);
    }
}
