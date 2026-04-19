package com.wikilive.controller;

import com.wikilive.dto.FactCheckRequest;
import com.wikilive.dto.FactCheckResponse;
import com.wikilive.service.FactCheckService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Fact-check linter endpoint. Always returns {@code 200 OK} — any failure is surfaced via
 * {@code ok=false} + {@code error} in the body so the sidebar panel can render it inline
 * (same contract as {@code /ask-table} and {@code /extract-tasks}).
 */
@RestController
@RequestMapping("/api/ai")
public class FactCheckController {

    private final FactCheckService service;

    public FactCheckController(FactCheckService service) {
        this.service = service;
    }

    @PostMapping("/fact-check")
    public FactCheckResponse check(@RequestBody FactCheckRequest req) {
        return service.check(req);
    }
}
