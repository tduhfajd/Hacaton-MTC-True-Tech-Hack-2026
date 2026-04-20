package com.wikilive.dto;

import java.util.List;

/**
 * Output of {@code POST /api/ai/digest}. Same error contract as the other AI services
 * ({@code ok=false} + {@code error} instead of 5xx). The {@link Summary} groups are
 * curated by the LLM — see {@code DigestService} system prompt for the exact contract.
 *
 * @param ok      false if AI is off / no tables / invalid LLM JSON / upstream error
 * @param summary three parallel bullet lists (may be empty, never null when {@code ok=true})
 * @param error   human-readable message rendered inline in the sidebar panel
 */
public record DigestResponse(
        boolean ok,
        Summary summary,
        String error) {

    /**
     * Three buckets of digest bullets:
     *
     * <ul>
     *   <li>{@code overview} — сводка текущего состояния таблиц: распределение по статусам,
     *       severity, владельцам; явные перекосы. Это НЕ diff — у сервиса нет истории, только
     *       текущий снимок. Раньше группа называлась {@code changed}, но модель регулярно
     *       галлюцинировала переходы типа «X стал Y», и мы переименовали и поле, и инструкцию
     *       в промпте, чтобы исключить этот класс ошибок.
     *   <li>{@code needsAttention} — «вот это требует действия прямо сейчас» (просрочки,
     *       критичные риски, записи без владельца)
     *   <li>{@code recommendations} — «что стоит сделать дальше» (не придумывать новые
     *       задачи, а обобщать наблюдения по таблицам)
     * </ul>
     *
     * <p>Каждый bullet — 1-2 предложения на русском, максимум 200 символов, без ссылок
     * на конкретные recordId.
     */
    public record Summary(
            List<String> overview,
            List<String> needsAttention,
            List<String> recommendations) {}
}
