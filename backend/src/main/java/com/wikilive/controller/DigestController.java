package com.wikilive.controller;

import com.wikilive.dto.DigestRequest;
import com.wikilive.dto.DigestResponse;
import com.wikilive.service.DigestService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Daily digest endpoint. Always returns {@code 200 OK} — любые ошибки уходят через
 * {@code ok=false} + {@code error} в теле (единый контракт с {@code /ask-table},
 * {@code /extract-tasks}, {@code /fact-check}).
 */
@RestController
@RequestMapping("/api/ai")
public class DigestController {

    private final DigestService service;

    public DigestController(DigestService service) {
        this.service = service;
    }

    @PostMapping("/digest")
    public DigestResponse digest(@RequestBody DigestRequest req) {
        return service.buildDigest(req);
    }
}
