package com.wikilive.controller;

import com.wikilive.dto.AskTableRequest;
import com.wikilive.dto.AskTableResponse;
import com.wikilive.service.AskTableService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes the natural-language {@code /ask} translator over MWS Tables. Intentionally
 * returns {@code 200 OK} with {@code ok=false} inside the payload on AI/validation errors
 * so the UI can inline the reason next to the failing block rather than chasing HTTP codes.
 */
@RestController
@RequestMapping("/api/ai")
public class AskController {

    private final AskTableService service;

    public AskController(AskTableService service) {
        this.service = service;
    }

    @PostMapping("/ask-table")
    public AskTableResponse askTable(@RequestBody AskTableRequest req) {
        return service.ask(req);
    }
}
