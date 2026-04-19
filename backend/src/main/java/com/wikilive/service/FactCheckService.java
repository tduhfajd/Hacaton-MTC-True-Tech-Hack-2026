package com.wikilive.service;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.wikilive.dto.FactCheckRequest;
import com.wikilive.dto.FactCheckRequest.TableRef;
import com.wikilive.dto.FactCheckResponse;
import com.wikilive.dto.FactCheckResponse.Issue;
import com.wikilive.dto.TableSummaryDto;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Fact-check linter: takes free-form page text + a set of embedded tables and asks MWS GPT to
 * surface every numeric/date/name claim that can be cross-checked against table data, marking
 * mismatches. The service never writes anything — it only reads tables and returns verdicts.
 *
 * <p>Error contract mirrors {@link AskTableService} and {@link ExtractTasksService}: AI off,
 * empty text, no tables, invalid LLM JSON, unknown tableId → {@code 200 OK} with
 * {@code ok=false} and a human-readable {@code error}. Callers render it inline in the sidebar
 * panel, no HTTP 500-chasing.
 */
@Service
public class FactCheckService {

    private static final Logger log = LoggerFactory.getLogger(FactCheckService.class);

    private static final int MAX_TEXT_LEN = 6_000;
    private static final int MAX_TABLES = 5;
    private static final int MAX_RECORDS_PER_TABLE = 50;
    private static final int MAX_ISSUES = 30;
    /**
     * Output budget for the LLM. Must fit ~30 issue objects (~60 tokens each) plus
     * the wrapping array — empirically 800 tokens was routinely truncated on demo
     * data with 20+ tasks, so we cap at 2000. If the model still overruns, the
     * forgiving parser in {@link #parseJsonForgiving} recovers whatever complete
     * issue objects arrived before the cut.
     */
    private static final int AI_MAX_TOKENS = 2000;

    private static final String SYSTEM_PROMPT = """
            Ты — fact-check линтер для wiki-редактора. На вход тебе дают:
              1) текст страницы (prose),
              2) снапшоты таблиц (records из MWS Tables), которые встроены в эту страницу.

            Задача: найти в тексте КОНКРЕТНЫЕ проверяемые утверждения (числа, даты, имена)
            и сверить их с таблицами. Верни ТОЛЬКО JSON без markdown:

            {
              "issues": [
                {
                  "claim": "<ДОСЛОВНАЯ цитата из prose, 3-80 символов>",
                  "claimValue": "<значение из текста в нормализованном виде: число, дата ISO или имя>",
                  "tableId": "<id таблицы, с которой сверял>",
                  "field": "<имя колонки или null, если сверка по count/агрегату>",
                  "tableValue": "<фактическое значение или агрегат: число, дата, список>",
                  "isMismatch": true,
                  "explanation": "<короткое объяснение на русском, до 200 символов>"
                }
              ]
            }

            Жёсткие правила:
            — claim обязан быть ДОСЛОВНОЙ подстрокой prose. Не перефразируй, не дополняй.
            — Проверяй только то, что РЕАЛЬНО можно проверить по данным таблиц:
              * количества (count, «N задач», «M товаров»);
              * агрегаты (сумма цен, средняя, max/min);
              * конкретные значения ячеек (статус, приоритет, дедлайн);
              * имена/фамилии, если они встречаются в колонках assignee/owner.
            — isMismatch=true только когда ты УВЕРЕН в расхождении. Если таблица не содержит
              данных для сверки — такое утверждение пропускай, не выдумывай tableValue.
            — Если claim совпадает с таблицей — можно вернуть его с isMismatch=false (UI
              покажет как «проверено»). Это опционально и только для явных чисел/дат.
            — Не выдавай subjective («хорошо», «много», «быстро»).
            — Не ссылайся на колонки, которых нет в снапшоте.
            — Максимум 30 issues. Если их нет — верни {"issues": []}.
            — Не придумывай tableId: используй ровно те id, что пришли на вход.""";

    private final AiService ai;
    private final TablesProxyService tables;
    private final ObjectMapper om;

    public FactCheckService(AiService ai, TablesProxyService tables, ObjectMapper om) {
        this.ai = ai;
        this.tables = tables;
        this.om = om;
    }

    public FactCheckResponse check(FactCheckRequest req) {
        if (req == null || req.pageText() == null || req.pageText().isBlank()) {
            return fail("пустой текст — нечего проверять");
        }
        if (!ai.isEnabled()) {
            return fail("AI отключён — не указан MWS_GPT_API_KEY");
        }
        List<TableRef> refs = req.tables() == null ? List.of() : req.tables();
        if (refs.isEmpty()) {
            return fail("на странице нет встроенных таблиц — нечего сверять");
        }
        if (refs.size() > MAX_TABLES) {
            refs = refs.subList(0, MAX_TABLES);
        }

        Map<String, TableSummaryDto> catalog = loadCatalog();
        List<Map<String, Object>> snapshots = new ArrayList<>();
        List<TableSummaryDto> resolved = new ArrayList<>();
        for (TableRef ref : refs) {
            if (ref == null || ref.tableId() == null || ref.tableId().isBlank()) continue;
            TableSummaryDto meta = catalog.get(ref.tableId());
            if (meta == null) {
                return fail("таблица не найдена: " + ref.tableId());
            }
            try {
                snapshots.add(snapshotTable(meta, ref.fieldHints()));
                resolved.add(meta);
            } catch (Exception e) {
                log.warn("fact-check: cannot snapshot table {}: {}", meta.id(), e.getMessage());
                return fail("не удалось получить данные таблицы «" + meta.name() + "»: " + e.getMessage());
            }
        }
        if (snapshots.isEmpty()) {
            return fail("не удалось подготовить ни одной таблицы для сверки");
        }

        String userPayload;
        try {
            userPayload = buildUserPayload(req.pageText(), snapshots);
        } catch (Exception e) {
            log.warn("fact-check: cannot serialize payload: {}", e.getMessage());
            return fail("внутренняя ошибка подготовки запроса");
        }

        String raw = ai.chatJson(SYSTEM_PROMPT, userPayload, AI_MAX_TOKENS);
        JsonNode json;
        try {
            json = parseJsonForgiving(raw);
        } catch (Exception e) {
            log.warn("fact-check: AI returned unparseable JSON: {}", truncate(raw, 400));
            return fail("AI вернул невалидный JSON: " + truncate(raw, 200));
        }

        List<Issue> issues = parseIssues(json, resolved);
        return new FactCheckResponse(true, issues, null);
    }

    private Map<String, TableSummaryDto> loadCatalog() {
        Map<String, TableSummaryDto> out = new LinkedHashMap<>();
        try {
            for (TableSummaryDto t : tables.listTables()) {
                out.put(t.id(), t);
            }
        } catch (Exception e) {
            log.warn("fact-check: cannot list tables: {}", e.getMessage());
        }
        return out;
    }

    private Map<String, Object> snapshotTable(TableSummaryDto meta, List<String> fieldHints) {
        JsonNode payload = tables.fetchRecords(meta.id(), meta.defaultViewId(), MAX_RECORDS_PER_TABLE);
        JsonNode recs = payload == null ? null : payload.path("data").path("records");
        List<Map<String, Object>> compact = new ArrayList<>();
        if (recs != null && recs.isArray()) {
            int i = 0;
            for (JsonNode r : recs) {
                if (i++ >= MAX_RECORDS_PER_TABLE) break;
                JsonNode fields = r.path("fields");
                Map<String, Object> row = new LinkedHashMap<>();
                if (fields != null && fields.isObject()) {
                    fields.fields().forEachRemaining(e -> {
                        if (fieldHints != null && !fieldHints.isEmpty()
                                && !fieldHints.contains(e.getKey())) return;
                        row.put(e.getKey(), jsonToPlain(e.getValue()));
                    });
                }
                compact.add(row);
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("tableId", meta.id());
        out.put("tableName", meta.name());
        out.put("recordCount", compact.size());
        out.put("records", compact);
        return out;
    }

    private static Object jsonToPlain(JsonNode v) {
        if (v == null || v.isNull()) return null;
        if (v.isTextual()) return v.asText();
        if (v.isNumber()) return v.numberValue();
        if (v.isBoolean()) return v.asBoolean();
        return v.toString();
    }

    private String buildUserPayload(String pageText, List<Map<String, Object>> snapshots)
            throws Exception {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("pageText", truncate(pageText, MAX_TEXT_LEN));
        payload.put("tables", snapshots);
        return "Данные для проверки:\n" + om.writeValueAsString(payload);
    }

    private List<Issue> parseIssues(JsonNode json, List<TableSummaryDto> resolved) {
        Map<String, String> nameById = new LinkedHashMap<>();
        for (TableSummaryDto t : resolved) nameById.put(t.id(), t.name());

        JsonNode arr = json.path("issues");
        List<Issue> out = new ArrayList<>();
        if (!arr.isArray()) return out;
        for (JsonNode i : arr) {
            String claim = nullIfBlank(i.path("claim").asText(null));
            if (claim == null) continue;
            String tableId = nullIfBlank(i.path("tableId").asText(null));
            if (tableId == null || !nameById.containsKey(tableId)) continue;
            String claimValue = nullIfBlank(i.path("claimValue").asText(null));
            String field = nullIfBlank(i.path("field").asText(null));
            String tableValue = nullIfBlank(i.path("tableValue").asText(null));
            boolean mismatch = i.path("isMismatch").asBoolean(false);
            String explanation = nullIfBlank(i.path("explanation").asText(null));
            if (explanation != null && explanation.length() > 240) {
                explanation = explanation.substring(0, 240) + "…";
            }
            out.add(new Issue(
                    claim, claimValue,
                    tableId, nameById.get(tableId),
                    field, tableValue,
                    mismatch, explanation));
            if (out.size() >= MAX_ISSUES) break;
        }
        return out;
    }

    /**
     * Parse the LLM response leniently. Strategy:
     * <ol>
     *   <li>Strip markdown fences (```json ... ```) and surrounding prose.</li>
     *   <li>Try strict {@code ObjectMapper.readTree} on the {@code {...}} span.</li>
     *   <li>On failure — most often because {@code max_tokens} cut the payload
     *       mid-object — stream-parse the {@code issues} array token by token and
     *       collect every object that was fully serialised before the cut.</li>
     * </ol>
     * This guarantees that a truncated response still renders usable findings
     * on the page instead of a blank "невалидный JSON" error.
     */
    JsonNode parseJsonForgiving(String raw) throws Exception {
        if (raw == null) throw new IllegalArgumentException("empty");
        String s = stripFences(raw.trim());
        int start = s.indexOf('{');
        int end = s.lastIndexOf('}');
        if (start >= 0 && end > start) {
            try {
                return om.readTree(s.substring(start, end + 1));
            } catch (Exception ignored) {
            }
        }
        return salvageIssuesArray(s);
    }

    private static String stripFences(String s) {
        if (s.startsWith("```")) {
            int nl = s.indexOf('\n');
            if (nl > 0) s = s.substring(nl + 1);
            if (s.endsWith("```")) s = s.substring(0, s.length() - 3).trim();
        }
        return s;
    }

    private JsonNode salvageIssuesArray(String s) throws Exception {
        int keyIdx = s.indexOf("\"issues\"");
        if (keyIdx < 0) throw new IllegalArgumentException("no issues array in response");
        int arrIdx = s.indexOf('[', keyIdx);
        if (arrIdx < 0) throw new IllegalArgumentException("issues array not opened");

        ArrayNode issues = om.createArrayNode();
        try (JsonParser p = om.getFactory().createParser(s.substring(arrIdx))) {
            if (p.nextToken() != JsonToken.START_ARRAY) {
                throw new IllegalArgumentException("issues is not an array");
            }
            while (true) {
                JsonToken t;
                try {
                    t = p.nextToken();
                } catch (Exception truncated) {
                    break;
                }
                if (t == null || t == JsonToken.END_ARRAY) break;
                if (t != JsonToken.START_OBJECT) continue;
                try {
                    JsonNode obj = om.readTree(p);
                    if (obj != null && obj.isObject()) issues.add(obj);
                } catch (Exception truncated) {
                    break;
                }
            }
        }
        if (issues.isEmpty()) {
            throw new IllegalArgumentException("no complete issue objects recovered");
        }
        ObjectNode root = om.createObjectNode();
        root.set("issues", issues);
        log.warn("fact-check: recovered {} issues from truncated JSON", issues.size());
        return root;
    }

    private static String nullIfBlank(String s) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty() || "null".equalsIgnoreCase(t)) return null;
        return t;
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }

    private static FactCheckResponse fail(String error) {
        return new FactCheckResponse(false, List.of(), error);
    }
}
