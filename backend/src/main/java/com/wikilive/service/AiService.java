package com.wikilive.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AiService {

    private static final Logger log = LoggerFactory.getLogger(AiService.class);
    private static final String DEFAULT_MODEL = "mws-gpt-alpha";

    private final String apiKey;
    private final String baseUrl;
    private final boolean enabled;
    private final HttpClient http;
    private final ObjectMapper om;

    public AiService(
            @Value("${MWS_GPT_API_KEY:}") String apiKey,
            @Value("${MWS_GPT_BASE_URL:https://api.gpt.mws.ru}") String baseUrl,
            ObjectMapper om) {
        this.apiKey = apiKey;
        this.baseUrl = baseUrl;
        this.enabled = apiKey != null && !apiKey.isBlank();
        this.om = om;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        if (enabled) {
            log.info("AI service enabled (MWS GPT)");
        } else {
            log.warn("AI service disabled — MWS_GPT_API_KEY not set");
        }
    }

    public boolean isEnabled() {
        return enabled;
    }

    public String complete(String text) {
        return chat(
                "Ты — AI-ассистент в wiki-редакторе WikiLive. Продолжи текст пользователя естественно, сохраняя стиль и тему. Отвечай только продолжением, без вступлений.",
                "Продолжи следующий текст:\n\n" + text);
    }

    public String summarize(String text) {
        return chat(
                "Ты — AI-ассистент в wiki-редакторе WikiLive. Создай краткое содержание (саммари) текста. Выдели ключевые тезисы. Отвечай только саммари.",
                "Сделай саммари следующего текста:\n\n" + text);
    }

    public String rewrite(String text) {
        return chat(
                "Ты — AI-ассистент в wiki-редакторе WikiLive. Перепиши текст: улучши стиль, исправь ошибки, сделай яснее. Отвечай только переписанным текстом.",
                "Перепиши следующий текст:\n\n" + text);
    }

    public String translate(String text, String lang) {
        String targetLang = (lang != null && !lang.isBlank()) ? lang : "английский";
        return chat(
                "Ты — AI-ассистент в wiki-редакторе WikiLive. Переведи текст на " + targetLang + ". Отвечай только переводом.",
                "Переведи на " + targetLang + ":\n\n" + text);
    }

    public String fromTable(String tableData) {
        return chat(
                "Ты — AI-ассистент в wiki-редакторе WikiLive. На основе данных таблицы создай краткий аналитический текстовый отчёт. Выдели ключевые выводы, тренды и интересные паттерны. Пиши на русском.",
                "Данные таблицы:\n\n" + tableData);
    }

    public String explain(String text) {
        return chat(
                "Ты — AI-ассистент в wiki-редакторе WikiLive. Объясни простым языком следующий текст. Разбери непонятные термины. Отвечай на русском.",
                "Объясни следующий текст:\n\n" + text);
    }

    private String chat(String systemPrompt, String userMessage) {
        if (!enabled) return "AI отключён — не указан MWS_GPT_API_KEY.";

        try {
            Map<String, Object> body = Map.of(
                    "model", DEFAULT_MODEL,
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt),
                            Map.of("role", "user", "content", truncate(userMessage, 6000))),
                    "temperature", 0.7,
                    "max_tokens", 1500);

            String json = om.writeValueAsString(body);

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/v1/chat/completions"))
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .timeout(Duration.ofSeconds(60))
                    .build();

            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());

            if (res.statusCode() != 200) {
                log.error("MWS GPT error {}: {}", res.statusCode(), res.body());
                return "Ошибка AI (HTTP " + res.statusCode() + ")";
            }

            JsonNode root = om.readTree(res.body());
            return root.path("choices").path(0).path("message").path("content").asText("(пустой ответ)");

        } catch (IOException | InterruptedException e) {
            log.error("MWS GPT call failed", e);
            Thread.currentThread().interrupt();
            return "Ошибка вызова AI: " + e.getMessage();
        }
    }

    public void chatStream(String systemPrompt, String userMessage, java.util.function.Consumer<String> onChunk) {
        if (!enabled) {
            onChunk.accept("AI отключён — не указан MWS_GPT_API_KEY.");
            return;
        }

        try {
            Map<String, Object> body = new java.util.HashMap<>(Map.of(
                    "model", DEFAULT_MODEL,
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt),
                            Map.of("role", "user", "content", truncate(userMessage, 6000))),
                    "temperature", 0.7,
                    "max_tokens", 1500));
            body.put("stream", true);

            String json = om.writeValueAsString(body);

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/v1/chat/completions"))
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .timeout(Duration.ofSeconds(120))
                    .build();

            HttpResponse<java.io.InputStream> res = http.send(req, HttpResponse.BodyHandlers.ofInputStream());

            if (res.statusCode() != 200) {
                onChunk.accept("Ошибка AI (HTTP " + res.statusCode() + ")");
                return;
            }

            try (var reader = new java.io.BufferedReader(new java.io.InputStreamReader(res.body(), java.nio.charset.StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    if (!line.startsWith("data: ")) continue;
                    String data = line.substring(6).trim();
                    if ("[DONE]".equals(data)) break;
                    try {
                        JsonNode chunk = om.readTree(data);
                        String delta = chunk.path("choices").path(0).path("delta").path("content").asText("");
                        if (!delta.isEmpty()) {
                            onChunk.accept(delta);
                        }
                    } catch (Exception ignored) {}
                }
            }

        } catch (IOException | InterruptedException e) {
            log.error("MWS GPT stream failed", e);
            Thread.currentThread().interrupt();
            onChunk.accept("Ошибка вызова AI: " + e.getMessage());
        }
    }

    public String getSystemPrompt(String action) {
        return switch (action) {
            case "complete" -> "Ты — AI-ассистент в wiki-редакторе WikiLive. Продолжи текст пользователя естественно, сохраняя стиль и тему. Отвечай только продолжением, без вступлений.";
            case "summarize" -> "Ты — AI-ассистент в wiki-редакторе WikiLive. Создай краткое содержание (саммари) текста. Выдели ключевые тезисы. Отвечай только саммари.";
            case "rewrite" -> "Ты — AI-ассистент в wiki-редакторе WikiLive. Перепиши текст: улучши стиль, исправь ошибки, сделай яснее. Отвечай только переписанным текстом.";
            case "translate" -> "Ты — AI-ассистент в wiki-редакторе WikiLive. Переведи текст на английский. Отвечай только переводом.";
            case "from-table" -> "Ты — AI-ассистент в wiki-редакторе WikiLive. На основе данных таблицы создай краткий аналитический текстовый отчёт. Выдели ключевые выводы, тренды и интересные паттерны. Пиши на русском.";
            case "explain" -> "Ты — AI-ассистент в wiki-редакторе WikiLive. Объясни простым языком следующий текст. Разбери непонятные термины. Отвечай на русском.";
            default -> "Ты — AI-ассистент в wiki-редакторе WikiLive.";
        };
    }

    private static String truncate(String s, int maxChars) {
        return s.length() <= maxChars ? s : s.substring(0, maxChars) + "…";
    }
}
