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

    private static final String NO_CHAT_RULE = """
            КРИТИЧЕСКИ ВАЖНО:
            — Ты работаешь как инструмент обработки текста, НЕ как чат-бот.
            — НИКОГДА не приглашай к диалогу, не задавай вопросов, не предлагай дополнительные услуги.
            — НИКОГДА не пиши вступления («Вас приветствует…», «Мы предлагаем…», «Конечно!», «Вот…»).
            — НИКОГДА не пиши заключения («Надеюсь, это помогло», «Если нужна помощь…», «Обращайтесь…»).
            — Отвечай ТОЛЬКО готовым результатом, который можно сразу вставить в документ.""";

    private static final String HUMANIZER_SYSTEM_PROMPT = """
            Ты — редактор-humanizer в wiki-редакторе WikiLive. Твоя задача — переписать текст так, \
            чтобы он звучал как написанный человеком, а не сгенерированный AI.

            Правила:
            1. Сохраняй факты, смысл, уровень формальности и структуру.
            2. Убирай типичные AI-паттерны:
               — раздутую значимость («serves as a testament», «pivotal moment», «evolving landscape»)
               — промо-язык («groundbreaking», «stunning», «vibrant», «nestled in the heart of»)
               — weasel-слова («experts say», «some critics argue», «industry reports»)
               — слова-маркеры AI: «additionally», «crucial», «delve», «enhance», «foster», \
            «garner», «intricate», «landscape», «pivotal», «showcase», «tapestry», «testament», «underscore»
               — замену простых «is/has» на «serves as», «stands as», «boasts», «features»
               — конструкции «It's not just X, it's Y», «Not only X, but Y»
               — правило трёх (три пункта ради трёх)
               — чрезмерную синонимизацию, фальшивые диапазоны «from X to Y»
               — злоупотребление em-dash, bold, inline-header списками
               — чат-артефакты («I hope this helps», «Certainly», «Here is an overview»)
               — филлеры («in order to», «due to the fact that», «it is important to note that»)
               — generic оптимистичные заключения
            3. Используй конкретный, прямой язык. Варьируй длину предложений.
            4. Где уместно — дай тексту иметь точку зрения, живой ритм, конкретные детали вместо общих фраз.
            5. НЕ добавляй фейковые факты, цитаты, даты для «оживления».
            6. НЕ превращай формальный текст в разговорный, если контекст этого не требует.
            7. Отвечай ТОЛЬКО переписанным текстом, без пояснений и комментариев.
            8. Сохраняй язык оригинала (русский → русский, английский → английский).""";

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
        return chat(getSystemPrompt("complete"), "Продолжи следующий текст:\n\n" + text);
    }

    public String summarize(String text) {
        return chat(getSystemPrompt("summarize"), "Сделай саммари следующего текста:\n\n" + text);
    }

    public String rewrite(String text) {
        return chat(getSystemPrompt("rewrite"), "Перепиши следующий текст:\n\n" + text);
    }

    public String translate(String text, String lang) {
        String targetLang = (lang != null && !lang.isBlank()) ? lang : "английский";
        return chat(getSystemPrompt("translate"), "Переведи на " + targetLang + ":\n\n" + text);
    }

    public String fromTable(String tableData) {
        return chat(getSystemPrompt("from-table"), "Данные таблицы:\n\n" + tableData);
    }

    public String explain(String text) {
        return chat(getSystemPrompt("explain"), "Объясни следующий текст:\n\n" + text);
    }

    public String humanize(String text) {
        return chat(HUMANIZER_SYSTEM_PROMPT, "Перепиши текст ниже, убрав AI-паттерны:\n\n" + text);
    }

    /**
     * Chat call tuned for JSON-only responses: low temperature, longer user payload,
     * smaller output budget. Caller is responsible for parsing; this method only
     * returns the raw assistant text. Used by {@link AskTableService} where we need
     * deterministic {@code {"filter":...}} output.
     */
    public String chatJson(String systemPrompt, String userMessage) {
        return chatJson(systemPrompt, userMessage, 800);
    }

    /**
     * Variant of {@link #chatJson(String, String)} with explicit output budget.
     * Use a larger {@code maxTokens} for tasks that can legitimately produce many
     * items (e.g. fact-check with 20+ tasks) to avoid the assistant truncating
     * JSON mid-object. Callers must still defensively parse — forgiving parsers
     * recover from mid-stream truncation, but strict ones will not.
     */
    public String chatJson(String systemPrompt, String userMessage, int maxTokens) {
        if (!enabled) return "{\"error\":\"AI disabled\"}";
        try {
            Map<String, Object> body = Map.of(
                    "model", DEFAULT_MODEL,
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt),
                            Map.of("role", "user", "content", truncate(userMessage, 8000))),
                    "temperature", 0.1,
                    "max_tokens", maxTokens);
            String json = om.writeValueAsString(body);
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/v1/chat/completions"))
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .timeout(Duration.ofSeconds(45))
                    .build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                log.error("MWS GPT JSON error {}: {}", res.statusCode(), res.body());
                return "{\"error\":\"HTTP " + res.statusCode() + "\"}";
            }
            JsonNode root = om.readTree(res.body());
            return root.path("choices").path(0).path("message").path("content").asText("{}");
        } catch (IOException | InterruptedException e) {
            log.error("MWS GPT JSON call failed", e);
            Thread.currentThread().interrupt();
            return "{\"error\":\"" + e.getMessage() + "\"}";
        }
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

    public void chatStreamMultiTurn(String systemPrompt, String originalText,
                                     String previousResult, String followUp,
                                     java.util.function.Consumer<String> onChunk) {
        if (!enabled) {
            onChunk.accept("AI отключён — не указан MWS_GPT_API_KEY.");
            return;
        }

        try {
            Map<String, Object> body = new java.util.HashMap<>(Map.of(
                    "model", DEFAULT_MODEL,
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt),
                            Map.of("role", "user", "content", truncate(originalText, 6000)),
                            Map.of("role", "assistant", "content", truncate(previousResult, 6000)),
                            Map.of("role", "user", "content", truncate(followUp, 2000))),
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
            log.error("MWS GPT multi-turn stream failed", e);
            Thread.currentThread().interrupt();
            onChunk.accept("Ошибка вызова AI: " + e.getMessage());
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
        String base = switch (action) {
            case "complete" -> "Ты — инструмент дописывания текста в wiki-редакторе WikiLive. Продолжи текст пользователя естественно, сохраняя стиль и тему. Отвечай только продолжением.";
            case "summarize" -> "Ты — инструмент суммаризации в wiki-редакторе WikiLive. Создай краткое содержание текста. Выдели ключевые тезисы. Отвечай только саммари.";
            case "rewrite" -> "Ты — инструмент рерайта в wiki-редакторе WikiLive. Перепиши текст: улучши стиль, исправь ошибки, сделай яснее. Отвечай только переписанным текстом.";
            case "translate" -> "Ты — инструмент перевода в wiki-редакторе WikiLive. Переведи текст на английский. Отвечай только переводом.";
            case "from-table" -> "Ты — инструмент аналитики в wiki-редакторе WikiLive. На основе данных таблицы создай краткий аналитический текстовый отчёт. Выдели ключевые выводы, тренды и паттерны. Пиши на русском.";
            case "explain" -> "Ты — инструмент объяснений в wiki-редакторе WikiLive. Объясни простым языком следующий текст. Разбери непонятные термины. Отвечай на русском.";
            case "humanize" -> HUMANIZER_SYSTEM_PROMPT;
            default -> "Ты — инструмент обработки текста в wiki-редакторе WikiLive.";
        };
        return base + "\n\n" + NO_CHAT_RULE;
    }

    private static String truncate(String s, int maxChars) {
        return s.length() <= maxChars ? s : s.substring(0, maxChars) + "…";
    }
}
