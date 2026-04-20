package com.wikilive.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.AskTableRequest;
import com.wikilive.dto.AskTableResponse;
import com.wikilive.dto.AskTableResponse.GeneratedQuery;
import com.wikilive.dto.AskTableResponse.SortClause;
import com.wikilive.dto.BindingEvaluateRequest.BindingClauseDto;
import com.wikilive.dto.BindingEvaluateRequest.BindingFilterDto;
import com.wikilive.dto.TableSummaryDto;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Natural-language ask over MWS Tables. Two phases:
 *
 * <ol>
 *   <li>If {@code tableId} is omitted, ask the LLM to pick one from the catalog; on failure
 *       fall back to the first table (deterministic, no silent wrong answer).</li>
 *   <li>Ask the LLM to translate the question into a strict JSON {@code {filter, sort, fields, limit}}
 *       over the selected table's real field schema. Parse tolerantly (strip code fences),
 *       validate every referenced field against the schema, then apply the filter and sort
 *       in-memory via {@link TableFilterUtil}.</li>
 * </ol>
 *
 * <p>Invalid JSON, unknown fields, disabled AI, empty table list — all return
 * {@code ok=false} with an explicit {@code error} so the UI can render it inline instead of
 * throwing a 500.
 */
@Service
public class AskTableService {

    private static final Logger log = LoggerFactory.getLogger(AskTableService.class);

    private static final int DEFAULT_LIMIT = 50;
    private static final int MAX_LIMIT = 200;
    private static final int MAX_QUESTION_LEN = 500;

    private static final String PICK_TABLE_SYSTEM = """
            Ты — роутер вопросов к таблицам. Тебе дают список таблиц с id и названием, и вопрос пользователя.
            Верни ТОЛЬКО JSON вида {"tableId":"<id>"} — строго один JSON-объект, без markdown, без пояснений.
            Выбери id таблицы, которая, по названию, лучше всего отвечает на вопрос.
            Если ни одна не подходит, всё равно выбери самую близкую. НИКАКИХ других ключей в ответе.""";

    private static final String ASK_SYSTEM = """
            Ты — транслятор вопросов на естественном языке в структурированный запрос к таблице.
            Тебе дают описание таблицы (название + поля с типами) и вопрос пользователя.
            Верни ТОЛЬКО один JSON-объект без markdown-ограждений и пояснений.

            Схема ответа:
            {
              "filter": {
                "clauses": [ { "field": "<точное имя поля>", "op": "=|!=|<|>|<=|>=|contains", "value": <string|number> } ],
                "logic": "and|or"
              },
              "sort": { "field": "<точное имя поля>", "direction": "asc|desc" } | null,
              "fields": ["<имя>", ...] | null,
              "limit": <int> | null
            }

            Жёсткие правила:
            — "field" во всех clauses и в sort ДОЛЖНО точно совпадать с одним из перечисленных имён полей (с учётом регистра).
            — Если вопрос не требует фильтра, верни clauses: [] и logic: "and".
            — Используй только операторы из списка. Для "содержит/contains/похоже на" используй "contains".
            — Значения строго string или number, никаких объектов, массивов, null внутри value.
            — Если вопрос про "все записи"/"everything"/"full list" — пустой filter, без sort, без limit.
            — Не выдумывай поля, не переименовывай их, не переводи названия.""";

    private final AiService ai;
    private final TablesProxyService tables;
    private final ObjectMapper om;

    public AskTableService(AiService ai, TablesProxyService tables, ObjectMapper om) {
        this.ai = ai;
        this.tables = tables;
        this.om = om;
    }

    public AskTableResponse ask(AskTableRequest req) {
        if (req == null || req.question() == null || req.question().isBlank()) {
            return fail(null, null, "пустой вопрос");
        }
        if (!ai.isEnabled()) {
            return fail(null, null, "AI отключён — не указан MWS_GPT_API_KEY");
        }
        String question = truncate(req.question(), MAX_QUESTION_LEN);

        List<TableSummaryDto> catalog;
        try {
            catalog = tables.listTables();
        } catch (Exception e) {
            log.warn("ask-table: cannot list tables: {}", e.getMessage());
            return fail(null, null, "не удалось получить список таблиц: " + e.getMessage());
        }
        if (catalog == null || catalog.isEmpty()) {
            return fail(null, null, "список таблиц пуст");
        }

        String tableId = (req.tableId() == null || req.tableId().isBlank())
                ? pickTable(question, catalog)
                : req.tableId();
        TableSummaryDto chosen = catalog.stream()
                .filter(t -> t.id().equals(tableId))
                .findFirst()
                .orElse(null);
        if (chosen == null) {
            return fail(tableId, null, "таблица не найдена: " + tableId);
        }

        List<FieldMeta> fields;
        try {
            fields = loadFields(chosen.id());
        } catch (Exception e) {
            log.warn("ask-table: cannot load fields for {}: {}", chosen.id(), e.getMessage());
            return fail(chosen.id(), chosen.name(), "не удалось получить поля: " + e.getMessage());
        }
        if (fields.isEmpty()) {
            return fail(chosen.id(), chosen.name(), "у таблицы нет полей");
        }

        GeneratedQuery query;
        try {
            query = translate(question, chosen, fields);
        } catch (AskException e) {
            return fail(chosen.id(), chosen.name(), e.getMessage());
        } catch (Exception e) {
            log.warn("ask-table: LLM translate failed: {}", e.getMessage());
            return fail(chosen.id(), chosen.name(), "ошибка AI: " + e.getMessage());
        }

        List<JsonNode> records;
        try {
            JsonNode payload = tables.fetchRecords(chosen.id(), null, Math.max(query.limit() == null ? DEFAULT_LIMIT : query.limit(), 50));
            records = new ArrayList<>();
            JsonNode arr = payload == null ? null : payload.path("data").path("records");
            if (arr != null && arr.isArray()) {
                for (JsonNode rec : arr) records.add(rec);
            }
        } catch (Exception e) {
            log.warn("ask-table: records fetch failed for {}: {}", chosen.id(), e.getMessage());
            return fail(chosen.id(), chosen.name(), "не удалось получить записи: " + e.getMessage());
        }

        List<JsonNode> filtered = TableFilterUtil.applyFilter(records, query.filter());
        if (query.sort() != null) {
            filtered = TableFilterUtil.applySort(filtered, query.sort().field(), query.sort().direction());
        }
        int matched = filtered.size();

        int limit = clampLimit(req.limit() != null ? req.limit() : query.limit());
        List<JsonNode> limited = filtered.size() > limit ? filtered.subList(0, limit) : filtered;

        List<String> projected = projectFields(req, query, fields);
        Map<String, String> fieldTypes = new LinkedHashMap<>();
        for (FieldMeta f : fields) fieldTypes.put(f.name, f.type);

        return new AskTableResponse(
                true,
                chosen.id(),
                chosen.name(),
                query,
                projected,
                Map.copyOf(fieldTypes),
                List.copyOf(limited),
                matched,
                null);
    }

    private String pickTable(String question, List<TableSummaryDto> catalog) {
        if (catalog.size() == 1) {
            return catalog.get(0).id();
        }
        StringBuilder listing = new StringBuilder();
        for (TableSummaryDto t : catalog) {
            listing.append("- id=\"").append(t.id())
                    .append("\", name=\"").append(t.name() == null ? "" : t.name())
                    .append("\"\n");
        }
        String user = "Таблицы:\n" + listing + "\nВопрос: " + question;
        String raw = ai.chatJson(PICK_TABLE_SYSTEM, user);
        try {
            JsonNode node = parseJsonStrict(raw);
            String id = node.path("tableId").asText("");
            for (TableSummaryDto t : catalog) {
                if (t.id().equals(id)) return id;
            }
        } catch (Exception e) {
            log.info("ask-table: table picker returned non-JSON ({}), fallback to first table", e.getMessage());
        }
        return catalog.get(0).id();
    }

    private GeneratedQuery translate(String question, TableSummaryDto chosen, List<FieldMeta> fields) {
        StringBuilder schema = new StringBuilder();
        schema.append("Таблица: \"").append(chosen.name() == null ? chosen.id() : chosen.name()).append("\"\n");
        schema.append("Поля:\n");
        for (FieldMeta f : fields) {
            schema.append("- \"").append(f.name).append("\" : ").append(f.type).append("\n");
        }
        String user = schema + "\nВопрос пользователя: " + question
                + "\n\nВерни JSON строго по схеме.";
        String raw = ai.chatJson(ASK_SYSTEM, user);
        JsonNode json;
        try {
            json = parseJsonStrict(raw);
        } catch (Exception e) {
            throw new AskException("AI вернул невалидный JSON: " + truncate(raw, 200));
        }

        Set<String> fieldNames = new HashSet<>();
        for (FieldMeta f : fields) fieldNames.add(f.name);

        BindingFilterDto filter = parseFilter(json.path("filter"), fieldNames);

        SortClause sort = null;
        JsonNode sortNode = json.path("sort");
        if (sortNode.isObject() && !sortNode.path("field").asText("").isBlank()) {
            String f = sortNode.path("field").asText();
            if (!fieldNames.contains(f)) {
                throw new AskException("неизвестное поле для сортировки: \"" + f + "\"");
            }
            String dir = sortNode.path("direction").asText("asc");
            if (!"asc".equalsIgnoreCase(dir) && !"desc".equalsIgnoreCase(dir)) dir = "asc";
            sort = new SortClause(f, dir.toLowerCase());
        }

        Integer limit = null;
        if (json.has("limit") && json.get("limit").isInt()) {
            int v = json.get("limit").intValue();
            if (v > 0) limit = clampLimit(v);
        }

        return new GeneratedQuery(filter, sort, limit);
    }

    private BindingFilterDto parseFilter(JsonNode filterNode, Set<String> fieldNames) {
        if (filterNode == null || filterNode.isMissingNode() || filterNode.isNull() || !filterNode.isObject()) {
            return new BindingFilterDto(List.of(), "and");
        }
        JsonNode clausesNode = filterNode.path("clauses");
        String logic = filterNode.path("logic").asText("and").toLowerCase();
        if (!logic.equals("or")) logic = "and";
        if (!clausesNode.isArray() || clausesNode.size() == 0) {
            return new BindingFilterDto(List.of(), logic);
        }
        List<BindingClauseDto> clauses = new ArrayList<>();
        for (JsonNode c : clausesNode) {
            String field = c.path("field").asText("").trim();
            String op = c.path("op").asText("=").trim();
            JsonNode valNode = c.path("value");
            if (field.isBlank() || !fieldNames.contains(field)) {
                throw new AskException("неизвестное поле в фильтре: \"" + field + "\"");
            }
            if (!isAllowedOp(op)) {
                throw new AskException("недопустимый оператор: \"" + op + "\"");
            }
            Object value;
            if (valNode.isNumber()) value = valNode.numberValue();
            else if (valNode.isTextual()) value = valNode.asText();
            else if (valNode.isBoolean()) value = valNode.asBoolean();
            else if (valNode.isMissingNode() || valNode.isNull()) value = "";
            else throw new AskException("значение должно быть строкой или числом (поле \"" + field + "\")");
            clauses.add(new BindingClauseDto(field, op, value));
        }
        return new BindingFilterDto(clauses, logic);
    }

    private static boolean isAllowedOp(String op) {
        return switch (op) {
            case "=", "!=", "<", ">", "<=", ">=", "contains" -> true;
            default -> false;
        };
    }

    private List<FieldMeta> loadFields(String tableId) {
        JsonNode payload = tables.fetchFields(tableId);
        JsonNode arr = payload == null ? null : payload.path("data").path("fields");
        List<FieldMeta> out = new ArrayList<>();
        if (arr != null && arr.isArray()) {
            for (JsonNode f : arr) {
                String name = f.path("name").asText("");
                if (name.isBlank()) continue;
                String type = f.path("type").asText("");
                out.add(new FieldMeta(name, type));
            }
        }
        return out;
    }

    private static List<String> projectFields(AskTableRequest req, GeneratedQuery query, List<FieldMeta> all) {
        // Prefer LLM-projected fields, otherwise expose the full schema and let UI decide.
        List<String> candidate = new ArrayList<>();
        if (query != null) {
            // Nothing from LLM to intersect yet — projection is provided separately via JSON.
        }
        for (FieldMeta f : all) candidate.add(f.name);
        return List.copyOf(candidate);
    }

    private JsonNode parseJsonStrict(String raw) throws Exception {
        if (raw == null) throw new IllegalArgumentException("empty");
        String s = raw.trim();
        // Strip common code-fences: ```json ... ``` or ``` ... ```
        if (s.startsWith("```")) {
            int firstNl = s.indexOf('\n');
            if (firstNl > 0) s = s.substring(firstNl + 1);
            if (s.endsWith("```")) s = s.substring(0, s.length() - 3);
        }
        // Extract outer JSON object (first "{" to last "}")
        int start = s.indexOf('{');
        int end = s.lastIndexOf('}');
        if (start < 0 || end <= start) {
            throw new IllegalArgumentException("no JSON object found");
        }
        return om.readTree(s.substring(start, end + 1));
    }

    private static int clampLimit(Integer limit) {
        if (limit == null || limit <= 0) return DEFAULT_LIMIT;
        return Math.min(limit, MAX_LIMIT);
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }

    private static AskTableResponse fail(String tableId, String tableName, String error) {
        return new AskTableResponse(
                false, tableId, tableName, null, List.of(), Map.of(), List.of(), 0, error);
    }

    public record FieldMeta(String name, String type) {}

    private static final class AskException extends RuntimeException {
        AskException(String message) { super(message); }
    }

    /** For tests: construct a deterministic prompt representation. */
    public Map<String, Object> describeSchemaForTest(TableSummaryDto chosen, List<FieldMeta> fields) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("tableName", chosen.name());
        m.put("fields", fields);
        return m;
    }
}
