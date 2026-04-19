package com.wikilive.controller;

import com.wikilive.dto.BindingEvaluateRequest;
import com.wikilive.dto.BindingEvaluateResponse;
import com.wikilive.service.BindingEvaluationService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/bindings")
public class BindingsController {

    private final BindingEvaluationService service;

    public BindingsController(BindingEvaluationService service) {
        this.service = service;
    }

    @PostMapping("/evaluate")
    public BindingEvaluateResponse evaluate(@RequestBody BindingEvaluateRequest req) {
        return new BindingEvaluateResponse(service.evaluate(req == null ? null : req.bindings()));
    }
}
