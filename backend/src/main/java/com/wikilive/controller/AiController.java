package com.wikilive.controller;

import com.wikilive.dto.AiRequest;
import com.wikilive.dto.AiResponse;
import com.wikilive.service.AiService;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/ai")
public class AiController {

    private final AiService ai;

    public AiController(AiService ai) {
        this.ai = ai;
    }

    @GetMapping("/status")
    public Map<String, Boolean> status() {
        return Map.of("enabled", ai.isEnabled());
    }

    @PostMapping("/complete")
    public AiResponse complete(@RequestBody AiRequest req) {
        requireEnabled();
        return new AiResponse(ai.complete(req.text()));
    }

    @PostMapping("/summarize")
    public AiResponse summarize(@RequestBody AiRequest req) {
        requireEnabled();
        return new AiResponse(ai.summarize(req.text()));
    }

    @PostMapping("/rewrite")
    public AiResponse rewrite(@RequestBody AiRequest req) {
        requireEnabled();
        return new AiResponse(ai.rewrite(req.text()));
    }

    @PostMapping("/translate")
    public AiResponse translate(@RequestBody AiRequest req) {
        requireEnabled();
        return new AiResponse(ai.translate(req.text(), req.lang()));
    }

    @PostMapping("/from-table")
    public AiResponse fromTable(@RequestBody AiRequest req) {
        requireEnabled();
        return new AiResponse(ai.fromTable(req.text()));
    }

    @PostMapping("/explain")
    public AiResponse explain(@RequestBody AiRequest req) {
        requireEnabled();
        return new AiResponse(ai.explain(req.text()));
    }

    @PostMapping("/humanize")
    public AiResponse humanize(@RequestBody AiRequest req) {
        requireEnabled();
        return new AiResponse(ai.humanize(req.text()));
    }

    @PostMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@RequestBody AiRequest req) {
        requireEnabled();
        SseEmitter emitter = new SseEmitter(120_000L);
        String action = req.action() != null ? req.action() : "complete";
        String systemPrompt = ai.getSystemPrompt(action);

        boolean hasFollowUp = req.followUp() != null && !req.followUp().isBlank()
                && req.context() != null && !req.context().isBlank();

        Thread.ofVirtual().start(() -> {
            try {
                if (hasFollowUp) {
                    ai.chatStreamMultiTurn(systemPrompt, req.text(), req.context(), req.followUp(), chunk -> {
                        try {
                            emitter.send(SseEmitter.event().data(Map.of("text", chunk)));
                        } catch (java.io.IOException e) {
                            emitter.completeWithError(e);
                            return;
                        }
                    });
                } else {
                    ai.chatStream(systemPrompt, req.text(), chunk -> {
                        try {
                            emitter.send(SseEmitter.event().data(Map.of("text", chunk)));
                        } catch (java.io.IOException e) {
                            emitter.completeWithError(e);
                            return;
                        }
                    });
                }
                emitter.send(SseEmitter.event().name("done").data("[DONE]"));
                emitter.complete();
            } catch (Exception e) {
                emitter.completeWithError(e);
            }
        });

        return emitter;
    }

    private void requireEnabled() {
        if (!ai.isEnabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI is disabled");
        }
    }
}
