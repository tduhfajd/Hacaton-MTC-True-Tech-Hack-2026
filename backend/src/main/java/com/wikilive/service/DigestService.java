package com.wikilive.service;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.wikilive.dto.DigestRequest;
import com.wikilive.dto.DigestRequest.TableRef;
import com.wikilive.dto.DigestResponse;
import com.wikilive.dto.DigestResponse.Summary;
import com.wikilive.dto.TableSummaryDto;
import com.wikilive.service.TableSnapshotUtil.Snapshot;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Daily-digest builder: summarises what's happening across the tables embedded on the current
 * page. Intended as the «open the page, hit ⚡ Digest, paste the summary into the doc» flow.
 *
 * <p>Error contract mirrors the other AI services ({@code AskTableService},
 * {@code ExtractTasksService}, {@code FactCheckService}): AI off, empty tables, unknown
 * tableId, invalid LLM JSON → {@code 200 OK} with {@code ok=false} and a human-readable
 * {@code error}. Callers render that inline — никаких 500-ок.
 *
 * <p>The service never writes to MWS Tables — it only reads. Bullet output is the LLM's
 * job, not the backend's: we pack a compact snapshot (via shared {@link TableSnapshotUtil})
 * and trust the model to produce three parallel lists (changed / needs attention /
 * recommendations). See {@link #SYSTEM_PROMPT} for the exact contract.
 */
@Service
public class DigestService {

    private static final Logger log = LoggerFactory.getLogger(DigestService.class);

    private static final int MAX_TABLES = 5;
    private static final int MAX_RECORDS_PER_TABLE = 30;
    private static final int MAX_BULLETS_PER_GROUP = 6;
    private static final int MAX_BULLET_LENGTH = 180;
    /** Output budget. 3 lists × ~6 bullets × ~70 tokens ≈ 1300 + JSON wrapping. Мы видели,
     * что MWS GPT любит длинные bullet'ы на кириллице (2 байта на символ → больше токенов),
     * так что берём 2200 с запасом. Если всё равно не влезает — forgiving parser в
     * {@link #parseJsonForgiving} восстановит то, что модель успела дописать. */
    private static final int AI_MAX_TOKENS = 2200;

    private static final String SYSTEM_PROMPT = """
            Ты — ассистент-аналитик wiki. На вход тебе дают снапшоты MWS Tables, встроенных
            в одну страницу wiki. Собери КОРОТКИЙ дайджест одним JSON-объектом, без markdown
            и без комментариев:

            {
              "overview": ["…", "…"],
              "needsAttention": ["…"],
              "recommendations": ["…"]
            }

            Семантика групп:
            — overview: краткая СВОДКА ТЕКУЩЕГО СОСТОЯНИЯ таблиц. Распределение по статусам,
              severity, владельцам; сколько всего записей; есть ли явные перекосы. НЕ пиши
              «X стал Y», «перешло из … в …», «новых задач за сутки N» — у тебя нет истории,
              только текущий снимок. Любая формулировка про изменение во времени —
              ЗАПРЕЩЕНА.
            — needsAttention: просроченные дедлайны, критичные открытые риски, записи без
              владельца, критические статусы — то, что требует действия СЕЙЧАС. Смотри на
              текущие значения полей, а не на мнимые переходы.
            — recommendations: 1-2 общих совета команде («разобрать P0 задачи», «назначить
              владельца критическим рискам»). НЕ ставь новые задачи, НЕ упоминай recordId.

            ЖЁСТКИЕ правила (нарушение = плохой ответ):
            — Каждый bullet ≤120 символов, ОДНО утверждение. Никаких перечислений через
              запятую длиной в абзац. Лучше «В работе 5 задач, 2 из них P0» вместо
              «В работе "Задача A", "Задача B", "Задача C", …».
            — МАКСИМУМ 4 bullet'а в каждой группе. Повторения не нужны.
            — Используй агрегаты (счётчики, суммы) вместо списка названий. Название задачи
              упоминай только если это критичный риск или просрочка.
            — Говори «в таблице «Задачи спринта»», не упоминай tableId.
            — Все три массива ОБЯЗАТЕЛЬНЫ, пустой массив — [].
            — Сырой JSON, без ```json```.

            Пример хорошего ответа для таблицы с 14 задачами:
            {
              "overview": [
                "В «Задачах спринта» 14 записей: 8 «В работе», 4 «Готово», 2 «Todo».",
                "У 3 задач приоритет P0, все три в работе.",
                "Равномерная нагрузка: по 3–4 задачи на исполнителя."
              ],
              "needsAttention": [
                "Задача «Onboarding tour» без assignee.",
                "В «Ключевых рисках» 1 риск «Высокий» без плана митигации."
              ],
              "recommendations": [
                "Распределить задачи без владельца до конца дня.",
                "Назначить встречу по открытым критическим рискам."
              ]
            }""";

    private final AiService ai;
    private final TableSnapshotUtil snapshotUtil;
    private final ObjectMapper om;

    public DigestService(AiService ai, TableSnapshotUtil snapshotUtil, ObjectMapper om) {
        this.ai = ai;
        this.snapshotUtil = snapshotUtil;
        this.om = om;
    }

    public DigestResponse buildDigest(DigestRequest req) {
        if (!ai.isEnabled()) {
            return fail("AI отключён — не указан MWS_GPT_API_KEY");
        }
        List<TableRef> refs = req == null || req.tables() == null ? List.of() : req.tables();
        if (refs.isEmpty()) {
            return fail("на странице нет встроенных таблиц — нечего суммировать");
        }
        if (refs.size() > MAX_TABLES) {
            refs = refs.subList(0, MAX_TABLES);
        }

        Map<String, TableSummaryDto> catalog = snapshotUtil.loadCatalog();
        List<Map<String, Object>> snapshots = new ArrayList<>();
        for (TableRef ref : refs) {
            if (ref == null || ref.tableId() == null || ref.tableId().isBlank()) continue;
            TableSummaryDto meta = catalog.get(ref.tableId());
            if (meta == null) {
                return fail("таблица не найдена: " + ref.tableId());
            }
            try {
                Snapshot snap = snapshotUtil.snapshot(meta, ref.fieldHints(), MAX_RECORDS_PER_TABLE);
                snapshots.add(snap.toLlmMap());
            } catch (Exception e) {
                log.warn("digest: cannot snapshot table {}: {}", meta.id(), e.getMessage());
                return fail("не удалось получить данные таблицы «" + meta.name() + "»: " + e.getMessage());
            }
        }
        if (snapshots.isEmpty()) {
            return fail("не удалось подготовить ни одной таблицы для дайджеста");
        }

        String userPayload;
        try {
            userPayload = buildUserPayload(snapshots, req == null ? null : req.timeWindowHours());
        } catch (Exception e) {
            log.warn("digest: cannot serialize payload: {}", e.getMessage());
            return fail("внутренняя ошибка подготовки запроса");
        }

        String raw = ai.chatJson(SYSTEM_PROMPT, userPayload, AI_MAX_TOKENS);
        JsonNode json;
        try {
            json = parseJsonForgiving(raw);
        } catch (Exception e) {
            log.warn("digest: AI returned unparseable JSON: {}", truncate(raw, 400));
            return fail("AI вернул невалидный JSON: " + truncate(raw, 200));
        }

        // Accept both "overview" (current contract) and legacy "changed" (in case the model
        // falls back to the old key name — harmless, same semantics, no history involved).
        JsonNode overviewNode = json.path("overview");
        if (overviewNode.isMissingNode() || overviewNode.isNull()) {
            overviewNode = json.path("changed");
        }
        Summary summary = new Summary(
                parseBullets(overviewNode),
                parseBullets(json.path("needsAttention")),
                parseBullets(json.path("recommendations")));
        if (summary.overview().isEmpty()
                && summary.needsAttention().isEmpty()
                && summary.recommendations().isEmpty()) {
            return fail("AI не сформировал дайджест — возможно, в таблицах недостаточно данных");
        }
        return new DigestResponse(true, summary, null);
    }

    private String buildUserPayload(List<Map<String, Object>> snapshots, Integer timeWindowHours)
            throws Exception {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("timeWindowHours", timeWindowHours == null ? 24 : Math.max(1, timeWindowHours));
        payload.put("tables", snapshots);
        return "Собери дайджест по таблицам:\n" + om.writeValueAsString(payload);
    }

    /**
     * Parse the LLM response leniently. Same strategy as {@code FactCheckService}: strict
     * parse first on the outer {@code {...}} span, and on failure (typically because
     * {@code max_tokens} cut the payload mid-string) stream-parse every known array key
     * independently and collect whatever complete string elements arrived before the cut.
     *
     * <p>В отличие от fact-check здесь три массива, не один — поэтому обходим их по
     * очереди и склеиваем в один {@link ObjectNode}. Если удалось спасти хоть один
     * bullet — считаем ответ полезным, иначе даём ошибку как обычно.</p>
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
                // fall through to salvage
            }
        }
        return salvageArrays(s);
    }

    private JsonNode salvageArrays(String s) throws Exception {
        ObjectNode root = om.createObjectNode();
        int saved = 0;
        // Try the current "overview" key first; fall back to legacy "changed" if the model
        // emitted the old shape. Whichever arrived we normalize into "overview" so downstream
        // parseBullets has a single source of truth.
        for (String key : new String[] {"overview", "changed", "needsAttention", "recommendations"}) {
            ArrayNode arr = salvageStringArray(s, key);
            if (arr.isEmpty()) continue;
            String targetKey = "changed".equals(key) ? "overview" : key;
            if (root.has(targetKey)) continue; // "overview" wins over legacy "changed"
            root.set(targetKey, arr);
            saved += arr.size();
        }
        if (!root.has("overview")) root.set("overview", om.createArrayNode());
        if (!root.has("needsAttention")) root.set("needsAttention", om.createArrayNode());
        if (!root.has("recommendations")) root.set("recommendations", om.createArrayNode());
        if (saved == 0) {
            throw new IllegalArgumentException("no complete bullets recovered");
        }
        log.warn("digest: recovered {} bullets from truncated JSON", saved);
        return root;
    }

    private ArrayNode salvageStringArray(String s, String key) {
        ArrayNode out = om.createArrayNode();
        int keyIdx = s.indexOf('"' + key + '"');
        if (keyIdx < 0) return out;
        int arrIdx = s.indexOf('[', keyIdx);
        if (arrIdx < 0) return out;
        try (JsonParser p = om.getFactory().createParser(s.substring(arrIdx))) {
            if (p.nextToken() != JsonToken.START_ARRAY) return out;
            while (true) {
                JsonToken t;
                try {
                    t = p.nextToken();
                } catch (Exception truncated) {
                    break;
                }
                if (t == null || t == JsonToken.END_ARRAY) break;
                if (t != JsonToken.VALUE_STRING) continue;
                try {
                    out.add(p.getText());
                } catch (Exception truncated) {
                    break;
                }
            }
        } catch (Exception ignored) {
            // swallow — any progress we made is already in `out`
        }
        return out;
    }

    private static String stripFences(String s) {
        if (s.startsWith("```")) {
            int nl = s.indexOf('\n');
            if (nl > 0) s = s.substring(nl + 1);
            if (s.endsWith("```")) s = s.substring(0, s.length() - 3).trim();
        }
        return s;
    }

    private static List<String> parseBullets(JsonNode arr) {
        List<String> out = new ArrayList<>();
        if (arr == null || !arr.isArray()) return out;
        for (JsonNode n : arr) {
            String s = n.asText(null);
            if (s == null) continue;
            String trimmed = s.trim();
            if (trimmed.isEmpty()) continue;
            if (trimmed.length() > MAX_BULLET_LENGTH) {
                trimmed = trimmed.substring(0, MAX_BULLET_LENGTH) + "…";
            }
            out.add(trimmed);
            if (out.size() >= MAX_BULLETS_PER_GROUP) break;
        }
        return out;
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }

    private static DigestResponse fail(String error) {
        return new DigestResponse(false, null, error);
    }
}
