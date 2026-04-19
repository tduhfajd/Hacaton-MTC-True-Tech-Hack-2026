package com.wikilive.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.ExtractTasksRequest;
import com.wikilive.dto.ExtractTasksResponse;
import com.wikilive.dto.ExtractTasksResponse.ExtractedTask;
import com.wikilive.dto.ExtractTasksResponse.FieldMapping;
import com.wikilive.dto.TableSummaryDto;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Extracts candidate action items from free-form text via MWS GPT and returns them as
 * {@link ExtractedTask suggestions} — WITHOUT writing anything to MWS Tables. The commit step
 * is a separate {@code POST /api/tables/{tableId}/rows/batch} call so the user can confirm
 * / edit suggestions in the modal before we touch the external system.
 *
 * <p>Error contract mirrors {@link AskTableService}: every internal failure (AI off, empty
 * input, invalid LLM JSON, unknown table) comes back as {@code ok=false} with a human-readable
 * {@code error} so the frontend can render the reason inline instead of chasing HTTP codes.
 */
@Service
public class ExtractTasksService {

    private static final Logger log = LoggerFactory.getLogger(ExtractTasksService.class);

    private static final int MAX_TEXT_LEN = 8_000;
    private static final int MAX_SUGGESTIONS = 25;

    private static final String SYSTEM_PROMPT = """
            Ты — извлекатель задач (action items) из рабочих текстов: встреч, заметок, списков на wiki-странице.
            Тебе дают произвольный текст. Верни ТОЛЬКО JSON без markdown:

            {
              "tasks": [
                {
                  "title": "<короткая формулировка задачи, повелительное наклонение>",
                  "assignee": "<имя или null, если не указано>",
                  "dueDate": "<строка с дедлайном в исходном виде, либо null>",
                  "sourceText": "<цитата из исходного текста, по которой понятна задача>"
                }
              ]
            }

            Жёсткие правила:
            — Возвращай только задачи, которые кто-то должен СДЕЛАТЬ. Не вытаскивай наблюдения, описания, общий контекст.
            — title — максимум 120 символов, без точки в конце, повелительное наклонение («Подготовить отчёт», «Написать письмо»).
            — assignee — только если в тексте явно назван ответственный (имя, @mention, «Alice», «я сделаю»). Иначе null.
            — dueDate — оставляй в исходном виде («до пятницы», «к 15 ноября», «на этой неделе»). Не пересчитывай в даты.
            — sourceText — ДОСЛОВНАЯ цитата из исходного текста длиной от 10 до 200 символов.
            — Если задач нет, верни {"tasks": []}.
            — Максимум 25 задач, даже если в тексте больше.
            — Не добавляй задач, которых нет в тексте. Не перефразируй чужие идеи. Не придумывай ответственных.""";

    private final AiService ai;
    private final TablesProxyService tables;
    private final ObjectMapper om;

    public ExtractTasksService(AiService ai, TablesProxyService tables, ObjectMapper om) {
        this.ai = ai;
        this.tables = tables;
        this.om = om;
    }

    public ExtractTasksResponse extract(ExtractTasksRequest req) {
        if (req == null || req.text() == null || req.text().isBlank()) {
            return fail(null, null, "пустой текст — нечего извлекать");
        }
        if (!ai.isEnabled()) {
            return fail(req == null ? null : req.tableId(), null,
                    "AI отключён — не указан MWS_GPT_API_KEY");
        }

        TableSummaryDto table = resolveTable(req.tableId());
        if (table == null) {
            return fail(req.tableId(), null, "таблица не найдена: " + req.tableId());
        }

        FieldMapping mapping;
        try {
            mapping = resolveMapping(table.id(), req);
        } catch (Exception e) {
            log.warn("extract-tasks: cannot load fields for {}: {}", table.id(), e.getMessage());
            return fail(table.id(), table.name(), "не удалось получить поля таблицы: " + e.getMessage());
        }
        if (mapping.titleField() == null || mapping.titleField().isBlank()) {
            return fail(table.id(), table.name(),
                    "не удалось определить поле-заголовок задачи. Укажите titleField явно.");
        }

        String raw = ai.chatJson(SYSTEM_PROMPT,
                "Извлеки задачи из текста ниже:\n\n" + truncate(req.text(), MAX_TEXT_LEN));
        JsonNode json;
        try {
            json = parseJsonStrict(raw);
        } catch (Exception e) {
            return fail(table.id(), table.name(),
                    "AI вернул невалидный JSON: " + truncate(raw, 200));
        }

        List<ExtractedTask> suggestions = parseTasks(json);
        return new ExtractTasksResponse(
                true, table.id(), table.name(), mapping, suggestions, null);
    }

    private TableSummaryDto resolveTable(String tableId) {
        if (tableId == null || tableId.isBlank()) return null;
        try {
            for (TableSummaryDto t : tables.listTables()) {
                if (tableId.equals(t.id())) return t;
            }
        } catch (Exception e) {
            log.warn("extract-tasks: cannot list tables: {}", e.getMessage());
        }
        return null;
    }

    /** Resolve logical slots ({@code title/assignee/dueDate}) → actual column names. Caller
     *  hints win; otherwise we match against a small synonym list that covers the demo tables
     *  and typical MWS Tables column names. Unmatched slots stay null — the UI must warn. */
    private FieldMapping resolveMapping(String tableId, ExtractTasksRequest req) {
        List<String> fields = loadFieldNames(tableId);
        String title = pickField(req.titleField(), fields, TITLE_SYNONYMS);
        String assignee = pickField(req.assigneeField(), fields, ASSIGNEE_SYNONYMS);
        String dueDate = pickField(req.dueDateField(), fields, DUE_DATE_SYNONYMS);
        return new FieldMapping(title, assignee, dueDate);
    }

    private List<String> loadFieldNames(String tableId) {
        JsonNode payload = tables.fetchFields(tableId);
        JsonNode arr = payload == null ? null : payload.path("data").path("fields");
        List<String> out = new ArrayList<>();
        if (arr != null && arr.isArray()) {
            for (JsonNode f : arr) {
                String name = f.path("name").asText("");
                if (!name.isBlank()) out.add(name);
            }
        }
        return out;
    }

    private static String pickField(String explicit, List<String> fields, List<String> synonyms) {
        if (explicit != null && !explicit.isBlank()) {
            for (String f : fields) if (f.equalsIgnoreCase(explicit)) return f;
            return explicit;
        }
        for (String syn : synonyms) {
            for (String f : fields) if (f.equalsIgnoreCase(syn)) return f;
        }
        return fields.isEmpty() ? null : fields.get(0);
    }

    private static final List<String> TITLE_SYNONYMS = List.of(
            "Задача", "Название", "Title", "Name", "Task", "Summary");
    private static final List<String> ASSIGNEE_SYNONYMS = List.of(
            "Ответственный", "Исполнитель", "Assignee", "Owner", "Responsible", "User");
    private static final List<String> DUE_DATE_SYNONYMS = List.of(
            "Срок", "Дедлайн", "Due", "Due Date", "Deadline", "Due date");

    private List<ExtractedTask> parseTasks(JsonNode json) {
        JsonNode arr = json.path("tasks");
        List<ExtractedTask> out = new ArrayList<>();
        if (!arr.isArray()) return out;
        for (JsonNode t : arr) {
            String title = t.path("title").asText("").trim();
            if (title.isBlank()) continue;
            if (title.length() > 200) title = title.substring(0, 200);
            String assignee = nullIfBlank(t.path("assignee").asText(null));
            String dueDate = nullIfBlank(t.path("dueDate").asText(null));
            String sourceText = nullIfBlank(t.path("sourceText").asText(null));
            out.add(new ExtractedTask(title, assignee, dueDate, sourceText));
            if (out.size() >= MAX_SUGGESTIONS) break;
        }
        return out;
    }

    private static String nullIfBlank(String s) {
        if (s == null) return null;
        String trimmed = s.trim();
        if (trimmed.isEmpty() || "null".equalsIgnoreCase(trimmed)) return null;
        return trimmed;
    }

    private JsonNode parseJsonStrict(String raw) throws Exception {
        if (raw == null) throw new IllegalArgumentException("empty");
        String s = raw.trim();
        if (s.startsWith("```")) {
            int nl = s.indexOf('\n');
            if (nl > 0) s = s.substring(nl + 1);
            if (s.endsWith("```")) s = s.substring(0, s.length() - 3);
        }
        int start = s.indexOf('{');
        int end = s.lastIndexOf('}');
        if (start < 0 || end <= start) {
            throw new IllegalArgumentException("no JSON object found");
        }
        return om.readTree(s.substring(start, end + 1));
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }

    private static ExtractTasksResponse fail(String tableId, String tableName, String error) {
        return new ExtractTasksResponse(false, tableId, tableName, null, List.of(), error);
    }

    /** For tests: exposes prompt-preview payload without calling the LLM. */
    public Map<String, Object> previewSchemaForTest(TableSummaryDto table, FieldMapping mapping) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("table", table);
        m.put("mapping", mapping);
        return m;
    }
}
