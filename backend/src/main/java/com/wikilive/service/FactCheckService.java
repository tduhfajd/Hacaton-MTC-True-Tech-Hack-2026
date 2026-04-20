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
import com.wikilive.service.TableSnapshotUtil.Snapshot;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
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
              2) сегодняшнюю дату: "now" (ISO "yyyy-MM-dd") и "nowMs" (миллисекунды),
              3) снапшоты таблиц (records + fieldTypes из MWS Tables), встроенных в страницу.

            Задача: найти в тексте КОНКРЕТНЫЕ проверяемые утверждения (числа, даты, имена,
            статусы задач, распределение по исполнителям, просроченность) и сверить их с
            таблицами. Верни ТОЛЬКО JSON без markdown:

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

            Формат данных (ВАЖНО — без этого сверка ломается):
            — Значения полей с fieldTypes "DateTime", "CreatedTime", "LastModifiedTime"
              приходят как целое число миллисекунд от Unix-эпохи (например 1775422800000).
              Всегда сравнивай их с "nowMs" напрямую либо переводи в календарную дату.
              Не считай такие числа количествами.
            — Поля "SingleSelect"/"MultiSelect" могут приходить как объекты
              {"name":"done",…} — бери значение из "name".
            — В каждой таблице есть блок "derived" с УЖЕ ПОСЧИТАННЫМИ АГРЕГАТАМИ:
                * derived.overdue.count — сколько задач просрочены (deadline < nowMs
                  и статус не закрыт). derived.overdue.examples — примеры названий.
                * derived.topAssignee.names — список имён с максимальным числом задач,
                  derived.topAssignee.count — это число.
                * derived.statusBreakdown.byStatus — count по каждому статусу,
                  derived.statusBreakdown.closedCount — сколько задач закрыто,
                  derived.statusBreakdown.total — всего записей.
              ИСПОЛЬЗУЙ derived КАК ИСТИНУ. Не пересчитывай эти числа сам — ты легко
              ошибёшься на 20+ строках. Твоя задача — верифицировать prose против
              derived, а не заниматься арифметикой.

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
            — Не придумывай tableId: используй ровно те id, что пришли на вход.

            Спец-правила для типовых утверждений:

            (А) Просроченность. Триггер: в prose есть подстрока «просроченных
                задач нет», «все в срок», «без задержек», «задержек нет» или явно
                эквивалентное утверждение. Алгоритм: возьми derived.overdue.count.
                Если > 0 — isMismatch=true, claim = ДОСЛОВНАЯ цитата из prose,
                tableValue="{count} просрочено: {examples через запятую}".
                Если = 0 — пропусти или верни isMismatch=false.

            (Б) Максимум по исполнителю. Триггер: в prose есть «больше всего
                задач на <имя>», «самый загруженный — <имя>», «всё на <имя>»
                или эквивалент с КОНКРЕТНЫМ именем. Алгоритм: возьми
                derived.topAssignee.names. Если ИМЯ из prose не входит в этот
                список ИЛИ в списке несколько имён (ничья), а prose называет
                одного — isMismatch=true,
                tableValue="реальный лидер: {names} ({count})".
                Если в prose нет конкретного имени — НЕ выдумывай claim.

            (В) Статус конкретной задачи. Триггер: в prose прямо сказано про
                конкретную задачу с упоминанием её состояния («<подстрока> уже
                завершён», «<подстрока> готов», «<подстрока> в проде»). Алгоритм:
                найди запись, у которой колонка Задача/Title/Name содержит эту
                подстроку. Сверь фактический Статус. Если утверждение из prose
                не соответствует фактическому статусу — isMismatch=true. НЕ
                копируй слова «X», «Y», «Z» и подобные плейсхолдеры — они
                использовались в этих правилах как ЧИСТО ИЛЛЮСТРАТИВНЫЕ, в
                claim должна быть ДОСЛОВНАЯ цитата из prose.

            Общее напоминание: если в prose нет триггера для (А)/(Б)/(В) —
            ПРОПУСКАЙ соответствующую проверку, ничего не возвращай по ней.""";

    private final AiService ai;
    private final TableSnapshotUtil snapshotUtil;
    private final ObjectMapper om;

    public FactCheckService(AiService ai, TableSnapshotUtil snapshotUtil, ObjectMapper om) {
        this.ai = ai;
        this.snapshotUtil = snapshotUtil;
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

        Map<String, TableSummaryDto> catalog = snapshotUtil.loadCatalog();
        List<Map<String, Object>> snapshots = new ArrayList<>();
        List<TableSummaryDto> resolved = new ArrayList<>();
        for (TableRef ref : refs) {
            if (ref == null || ref.tableId() == null || ref.tableId().isBlank()) continue;
            TableSummaryDto meta = catalog.get(ref.tableId());
            if (meta == null) {
                return fail("таблица не найдена: " + ref.tableId());
            }
            try {
                Snapshot snap = snapshotUtil.snapshot(meta, ref.fieldHints(), MAX_RECORDS_PER_TABLE);
                Map<String, Object> llmMap = snap.toLlmMap();
                // Attach column types so the LLM can distinguish ms-timestamps from plain
                // numbers (without this, Дедлайн=1775422800000 is treated as "a big number",
                // not a date — which silently defeats every overdue/deadline check). Best
                // effort: if fetchFields fails, we log+continue with empty types.
                Map<String, String> types = snapshotUtil.loadFieldTypes(meta.id());
                if (!types.isEmpty()) llmMap.put("fieldTypes", types);
                // LLMs are terrible at enumerating through 20+ rows and doing numeric
                // comparisons against nowMs — they reliably miss overdue records even with
                // explicit instructions. Pre-compute the two aggregates that our demo page
                // relies on (overdue tasks, busiest assignee) here, deterministically,
                // and feed them to the LLM as a "derived" block so it can just VERIFY
                // prose against facts instead of computing math.
                Map<String, Object> derived = computeDerived(snap.records(), types, System.currentTimeMillis());
                if (!derived.isEmpty()) llmMap.put("derived", derived);
                snapshots.add(llmMap);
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

    private String buildUserPayload(String pageText, List<Map<String, Object>> snapshots)
            throws Exception {
        Map<String, Object> payload = new LinkedHashMap<>();
        // "now" gives the LLM a deterministic reference point for overdue checks.
        // Without this there's literally no way for the model to evaluate claims like
        // «просроченных задач нет» — it would have to guess today's date from training
        // cutoff, which in practice yields "I can't verify → skip". We send both ISO
        // (for logs / explanations) and epoch ms (so the model can compare against
        // raw DateTime values without re-parsing).
        LocalDate today = LocalDate.now(ZoneId.systemDefault());
        long nowMs = today.atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        payload.put("now", today.toString());
        payload.put("nowMs", nowMs);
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

    // ---------------- derived-facts pre-compute ----------------

    private static final Set<String> CLOSED_STATUSES = Set.of(
            "done", "готово", "закрыто", "completed", "closed", "resolved", "fixed");

    private static final List<String> DEADLINE_HINTS = List.of(
            "дедлайн", "due", "deadline", "срок");

    private static final List<String> STATUS_HINTS = List.of(
            "статус", "status", "состояние");

    private static final List<String> ASSIGNEE_HINTS = List.of(
            "исполнитель", "assignee", "owner", "ответственный", "ответствен", "assigned");

    /**
     * Deterministically computes the two aggregates that LLMs repeatedly botch on real
     * sprint data: count of overdue tasks and the busiest assignee. By shipping the
     * answers as hard facts inside the {@code derived} block, the prompt shrinks from
     * "here are 25 rows, please enumerate and compare against nowMs yourself" to
     * "here's {@code overdueCount=2}, just verify prose". Empirically this turns
     * flaky overdue detection into reliable detection.
     *
     * <p>Best-effort: if we can't identify deadline / status / assignee columns (missing
     * fieldTypes, unusual schema) we skip that branch silently — the LLM still has raw
     * records and types to fall back on.
     */
    private Map<String, Object> computeDerived(List<Map<String, Object>> records,
                                               Map<String, String> fieldTypes,
                                               long nowMs) {
        Map<String, Object> out = new LinkedHashMap<>();
        if (records == null || records.isEmpty()) return out;
        String deadlineField = findField(fieldTypes, records, DEADLINE_HINTS,
                Set.of("DateTime", "CreatedTime", "LastModifiedTime"));
        String statusField = findField(fieldTypes, records, STATUS_HINTS, null);
        String assigneeField = findField(fieldTypes, records, ASSIGNEE_HINTS, null);

        if (deadlineField != null) {
            List<String> overdueTitles = new ArrayList<>();
            for (Map<String, Object> row : records) {
                Object dl = row.get(deadlineField);
                if (!(dl instanceof Number num)) continue;
                long deadlineMs = num.longValue();
                if (deadlineMs <= 0 || deadlineMs >= nowMs) continue;
                if (statusField != null && isClosed(row.get(statusField))) continue;
                overdueTitles.add(firstTextValue(row));
                if (overdueTitles.size() >= 10) break;
            }
            Map<String, Object> overdue = new LinkedHashMap<>();
            overdue.put("deadlineField", deadlineField);
            overdue.put("statusField", statusField);
            overdue.put("count", overdueTitles.size());
            overdue.put("examples", overdueTitles);
            out.put("overdue", overdue);
        }

        if (assigneeField != null) {
            Map<String, Integer> counts = new HashMap<>();
            for (Map<String, Object> row : records) {
                String name = plainString(row.get(assigneeField));
                if (name == null || name.isBlank()) continue;
                counts.merge(name, 1, Integer::sum);
            }
            if (!counts.isEmpty()) {
                int max = counts.values().stream().max(Comparator.naturalOrder()).orElse(0);
                List<String> leaders = new ArrayList<>();
                for (Map.Entry<String, Integer> e : counts.entrySet()) {
                    if (e.getValue() == max) leaders.add(e.getKey());
                }
                Map<String, Object> leader = new LinkedHashMap<>();
                leader.put("field", assigneeField);
                leader.put("names", leaders);
                leader.put("count", max);
                out.put("topAssignee", leader);
            }
        }

        if (statusField != null) {
            Map<String, Integer> counts = new HashMap<>();
            int closed = 0;
            for (Map<String, Object> row : records) {
                Object st = row.get(statusField);
                String s = plainString(st);
                if (s == null) continue;
                counts.merge(s, 1, Integer::sum);
                if (isClosed(st)) closed++;
            }
            Map<String, Object> stat = new LinkedHashMap<>();
            stat.put("field", statusField);
            stat.put("byStatus", counts);
            stat.put("closedCount", closed);
            stat.put("total", records.size());
            out.put("statusBreakdown", stat);
        }

        return out;
    }

    private static String findField(Map<String, String> fieldTypes,
                                    List<Map<String, Object>> records,
                                    List<String> nameHints,
                                    Set<String> allowedTypes) {
        // Prefer fieldTypes when present — gives us type precision for date columns.
        if (fieldTypes != null && !fieldTypes.isEmpty()) {
            for (Map.Entry<String, String> e : fieldTypes.entrySet()) {
                String low = e.getKey().toLowerCase(Locale.ROOT);
                for (String hint : nameHints) {
                    if (!low.contains(hint)) continue;
                    if (allowedTypes != null && !allowedTypes.contains(e.getValue())) continue;
                    return e.getKey();
                }
            }
        }
        // Fallback: scan record keys (no type filter possible here).
        if (allowedTypes == null) {
            for (Map<String, Object> row : records) {
                for (String key : row.keySet()) {
                    String low = key.toLowerCase(Locale.ROOT);
                    for (String hint : nameHints) {
                        if (low.contains(hint)) return key;
                    }
                }
                break; // first row is enough for key discovery
            }
        }
        return null;
    }

    private static boolean isClosed(Object statusValue) {
        String s = plainString(statusValue);
        if (s == null) return false;
        return CLOSED_STATUSES.contains(s.toLowerCase(Locale.ROOT).trim());
    }

    private static String plainString(Object v) {
        if (v == null) return null;
        if (v instanceof String s) return s;
        if (v instanceof Number n) return n.toString();
        if (v instanceof Boolean b) return b.toString();
        // Flatten JSON-ish {"name":"done",…} from MWS Tables select fields.
        String raw = v.toString();
        int nameIdx = raw.indexOf("\"name\":\"");
        if (nameIdx >= 0) {
            int from = nameIdx + "\"name\":\"".length();
            int to = raw.indexOf('"', from);
            if (to > from) return raw.substring(from, to);
        }
        return raw;
    }

    private static String firstTextValue(Map<String, Object> row) {
        // Picks the first plausible "name/title" text so overdue.examples is human-readable.
        for (Map.Entry<String, Object> e : row.entrySet()) {
            String key = e.getKey().toLowerCase(Locale.ROOT);
            if (key.contains("задача") || key.contains("title") || key.contains("name")
                    || key.contains("наименование")) {
                String s = plainString(e.getValue());
                if (s != null && !s.isBlank()) return s;
            }
        }
        // Fallback: first non-blank string value.
        for (Object v : row.values()) {
            String s = plainString(v);
            if (s != null && !s.isBlank()) return s;
        }
        return "?";
    }
}
