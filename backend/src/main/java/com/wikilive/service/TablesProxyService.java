package com.wikilive.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.TableSummaryDto;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

@Service
public class TablesProxyService {

    private static final String DEFAULT_BASE = "https://tables.mws.ru/fusion/v1/datasheets";
    private static final Logger log = LoggerFactory.getLogger(TablesProxyService.class);

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();

    @Value("${MWS_TABLES_BASE_URL:https://tables.mws.ru/fusion/v1/datasheets}")
    private String baseUrl;

    @Value("${MWS_TABLES_TOKEN:}")
    private String token;

    @Value("${MOCK_TABLES:true}")
    private boolean mockTables;

    @Value("${MWS_SPACE_ID:}")
    private String spaceId;

    /** JSON array: [{"id":"...","name":"...","defaultViewId":"..."}] */
    @Value("${MWS_TABLE_CATALOG:}")
    private String tableCatalogJson;

    /**
     * Holds datasheets created through {@link #createDatasheet} while running in mock mode.
     * In mock mode we have no real upstream to discover them from, so the UI needs an
     * in-process memo to keep the freshly-created table visible in the {@code /extract-tasks}
     * modal for the rest of the session. Never used in real mode.
     */
    private final List<TableSummaryDto> mockCreatedTables = new CopyOnWriteArrayList<>();

    public TablesProxyService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public List<TableSummaryDto> listTables() {
        if (useMock()) {
            List<TableSummaryDto> base = parseCatalogOrDefault();
            if (mockCreatedTables.isEmpty()) return base;
            List<TableSummaryDto> merged = new ArrayList<>(base.size() + mockCreatedTables.size());
            merged.addAll(base);
            merged.addAll(mockCreatedTables);
            return merged;
        }
        List<TableSummaryDto> catalog = parseCatalogJson();
        if (spaceId != null && !spaceId.isBlank()) {
            return fetchTablesFromSpace(catalog);
        }
        if (!catalog.isEmpty()) {
            return catalog;
        }
        throw new ResponseStatusException(
                HttpStatus.NOT_IMPLEMENTED,
                "MWS Tables catalog is not configured. Set MWS_SPACE_ID or provide MWS_TABLE_CATALOG.");
    }

    private List<TableSummaryDto> fetchTablesFromSpace(List<TableSummaryDto> fallbackCatalog) {
        try {
            String rootUrl = (baseUrl == null || baseUrl.isBlank()) ? "https://tables.mws.ru/fusion/v1" : baseUrl.replaceAll("/datasheets$", "");
            if (rootUrl.endsWith("/datasheets")) rootUrl = rootUrl.substring(0, rootUrl.length() - 11);
            URI uri = URI.create(rootUrl + "/spaces/" + spaceId + "/nodes");
            JsonNode result = doGet(uri);
            JsonNode nodes = result.path("data").path("nodes");
            if (!nodes.isArray()) return List.of();
            List<TableSummaryDto> out = new ArrayList<>();
            for (JsonNode n : nodes) {
                if (!"Datasheet".equals(n.path("type").asText())) continue;
                out.add(new TableSummaryDto(
                        n.path("id").asText(),
                        n.path("name").asText(),
                        null));
            }
            return out;
        } catch (Exception e) {
            if (!fallbackCatalog.isEmpty()) {
                log.warn("MWS tables discovery failed, using configured catalog fallback: {}", e.getMessage());
                return fallbackCatalog;
            }
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "MWS tables discovery failed and no fallback catalog is configured: " + e.getMessage());
        }
    }

    public JsonNode fetchRecords(String tableId, String viewId, int pageSize) {
        if (useMock()) {
            return mockRecordsPayload(tableId);
        }
        String root = resolveBase();
        UriComponentsBuilder ub =
                UriComponentsBuilder.fromUriString(root + "/" + tableId + "/records")
                        .queryParam("fieldKey", "name")
                        .queryParam("pageSize", Math.min(Math.max(pageSize, 1), 1000));
        if (viewId != null && !viewId.isBlank()) {
            ub.queryParam("viewId", viewId);
        }
        return doGet(ub.build().toUri());
    }

    public JsonNode fetchFields(String tableId) {
        if (useMock()) {
            return mockFieldsPayload(tableId);
        }
        String root = resolveBase();
        URI uri = UriComponentsBuilder.fromUriString(root + "/" + tableId + "/fields")
                .queryParam("fieldKey", "name")
                .build().toUri();
        return doGet(uri);
    }

    public JsonNode fetchViews(String tableId) {
        if (useMock()) {
            return mockViewsPayload(tableId);
        }
        String root = resolveBase();
        URI uri = UriComponentsBuilder.fromUriString(root + "/" + tableId + "/views").build().toUri();
        return doGet(uri);
    }

    /**
     * Batch-create records in the target table. Accepts a list of row objects that each hold
     * a plain {@code fields} map (field name → value). In mock mode we synthesize deterministic
     * {@code recordId}s ({@code mock-<timestamp>-<i>}) so frontend wiring / tests stay
     * reproducible. In real mode we POST to MWS Tables with {@code fieldKey=name}; on
     * {@code >=400} responses we raise {@link ResponseStatusException} so the controller can
     * translate it into a whole-batch failure payload — same pattern as {@link #updateRecord}.
     */
    public JsonNode createRecords(String tableId, List<Map<String, Object>> rows) {
        if (useMock()) {
            return mockCreateResponse(rows);
        }
        String root = resolveBase();
        URI uri = UriComponentsBuilder.fromUriString(root + "/" + tableId + "/records").build().toUri();
        try {
            List<Map<String, Object>> payload = new ArrayList<>();
            for (Map<String, Object> fields : rows) {
                payload.add(Map.of("fields", fields));
            }
            String body = objectMapper.writeValueAsString(Map.of(
                    "records", payload,
                    "fieldKey", "name"));
            HttpRequest req = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(45))
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + token)
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 400) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "MWS Tables HTTP " + res.statusCode() + ": " + truncate(res.body(), 500));
            }
            return objectMapper.readTree(res.body());
        } catch (IOException | InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "MWS Tables request failed: " + e.getMessage());
        }
    }

    public JsonNode updateRecord(String tableId, String recordId, JsonNode fieldsPayload) {
        if (useMock()) {
            return mockUpdateResponse(recordId, fieldsPayload);
        }
        String root = resolveBase();
        URI uri = UriComponentsBuilder.fromUriString(root + "/" + tableId + "/records").build().toUri();
        try {
            String body = objectMapper.writeValueAsString(Map.of(
                    "records", List.of(Map.of("recordId", recordId, "fields", fieldsPayload)),
                    "fieldKey", "name"
            ));
            HttpRequest req = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(30))
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + token)
                    .method("PATCH", HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 400) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY, "MWS Tables HTTP " + res.statusCode() + ": " + truncate(res.body(), 500));
            }
            return objectMapper.readTree(res.body());
        } catch (IOException | InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "MWS Tables request failed: " + e.getMessage());
        }
    }

    /**
     * Create a new datasheet in MWS Tables using one of the predefined schema templates.
     * Returns the {@link TableSummaryDto} so the caller can immediately pass its
     * {@code id} to {@code /extract-tasks} or any other flow that needs a real table.
     *
     * <p>In mock mode we synthesize an id like {@code mock-table-<ts>} and remember it
     * in {@link #mockCreatedTables} so subsequent {@link #listTables()} calls see it.
     * In real mode we POST {@code /spaces/{spaceId}/datasheets} with a body matching
     * the Fusion v1 shape already validated by {@code tools/seed-demo/schemas.mjs}
     * (every field carries an explicit {@code property} object — the API rejects
     * fields without it with {@code 400 "Недопустимое значение $fields[…].property"}).
     */
    public TableSummaryDto createDatasheet(String rawName, String template) {
        String name = rawName == null ? "" : rawName.trim();
        if (name.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Имя таблицы не должно быть пустым.");
        }
        if (name.length() > 120) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Имя таблицы слишком длинное (макс. 120 символов).");
        }
        Map<String, Object> schema = buildTemplateSchema(template, name);
        if (useMock()) {
            String id = "mock-table-" + System.currentTimeMillis();
            TableSummaryDto dto = new TableSummaryDto(id, name, null);
            mockCreatedTables.add(dto);
            log.info("Mock-mode createDatasheet: name=«{}» template=«{}» id={}", name, template, id);
            return dto;
        }
        if (spaceId == null || spaceId.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_IMPLEMENTED,
                    "MWS_SPACE_ID не задан — создание таблиц недоступно.");
        }
        String rootUrl = resolveRootUrl();
        URI uri = URI.create(rootUrl + "/spaces/" + spaceId + "/datasheets");
        try {
            String body = objectMapper.writeValueAsString(schema);
            HttpRequest req = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(30))
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + token)
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 400) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "MWS Tables HTTP " + res.statusCode() + ": " + truncate(res.body(), 500));
            }
            JsonNode tree = objectMapper.readTree(res.body());
            String id = tree.path("data").path("id").asText(null);
            if (id == null || id.isBlank()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "MWS Tables вернул ответ без data.id: " + truncate(res.body(), 300));
            }
            // MWS Tables seeds every fresh datasheet with 3 blank placeholder rows
            // (same behavior the seed utility in tools/seed-demo/seed.mjs has to wipe
            // out). Left as-is they pollute the /extract-tasks flow: the embed shows
            // "3 пустые записи" before any AI-extracted row lands. Best-effort cleanup
            // here keeps the newly-created table pristine for the user.
            wipePlaceholderRowsBestEffort(id);
            log.info("Created datasheet «{}» id={} template={}", name, id, template);
            return new TableSummaryDto(id, name, null);
        } catch (IOException | InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "MWS Tables request failed: " + e.getMessage());
        }
    }

    /**
     * Fetches all record ids on a freshly-created datasheet and deletes them in one
     * {@code DELETE /records?recordIds=…} call. We never want a failure here to bubble
     * up as a whole-create failure — the datasheet is already created and usable, so
     * at worst the user sees 3 extra empty rows. Logs a warning so it's findable.
     */
    private void wipePlaceholderRowsBestEffort(String tableId) {
        try {
            JsonNode recs = fetchRecords(tableId, null, 50);
            JsonNode arr = recs == null ? null : recs.path("data").path("records");
            if (arr == null || !arr.isArray() || arr.isEmpty()) return;
            List<String> ids = new ArrayList<>();
            for (JsonNode r : arr) {
                String rid = r.path("recordId").asText(null);
                if (rid != null && !rid.isBlank()) ids.add(rid);
            }
            if (ids.isEmpty()) return;
            String root = resolveBase();
            URI uri = URI.create(root + "/" + tableId + "/records?recordIds="
                    + String.join(",", ids));
            HttpRequest req = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(15))
                    .header("Accept", "application/json")
                    .header("Authorization", "Bearer " + token)
                    .DELETE()
                    .build();
            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 400) {
                log.warn("Placeholder cleanup: MWS Tables HTTP {} for table {}: {}",
                        res.statusCode(), tableId, truncate(res.body(), 200));
            } else {
                log.info("Placeholder cleanup: removed {} auto-seeded row(s) from {}", ids.size(), tableId);
            }
        } catch (IOException | InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Placeholder cleanup failed for {}: {}", tableId, e.getMessage());
        } catch (Exception e) {
            log.warn("Placeholder cleanup failed for {}: {}", tableId, e.getMessage());
        }
    }

    /**
     * Build a {@code {name, fields[]}} body for {@code POST /spaces/{id}/datasheets}
     * matching the template the caller requested. New templates go here — the
     * frontend stays oblivious to MWS Tables field-schema quirks on purpose.
     */
    Map<String, Object> buildTemplateSchema(String template, String name) {
        String key = (template == null || template.isBlank()) ? "extract-tasks" : template;
        Map<String, Object> schema = new LinkedHashMap<>();
        schema.put("name", name);
        schema.put("fields", fieldsForTemplate(key));
        return schema;
    }

    private static List<Map<String, Object>> fieldsForTemplate(String template) {
        if (!"extract-tasks".equals(template)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Неизвестный шаблон таблицы: " + template);
        }
        // Mirrors TASKS_SCHEMA from tools/seed-demo/schemas.mjs but trimmed to the 4
        // fields the /extract-tasks wizard actually writes: Задача / Исполнитель /
        // Дедлайн / Статус. Keeping this tight matters because MWS Tables v1 does NOT
        // support dropping columns later, and extra empty columns make the embedded
        // view noisy. We can always add a second template if users ask for more.
        //
        // NOTE: Дедлайн is SingleText, not DateTime, on purpose. The LLM in
        // ExtractTasksService emits dueDate as free-form Russian text ("до пятницы",
        // "на следующей неделе", "к 25 апреля") — by design, to preserve human intent.
        // Sending that to a DateTime field causes MWS Tables to SILENTLY drop all
        // fields in the record (no 4xx), so rows appear but are empty. SingleText is
        // the honest shape; users can re-type Дедлайн as DateTime later if they want.
        List<Map<String, Object>> fields = new ArrayList<>();
        fields.add(simpleText("Задача"));
        fields.add(simpleText("Исполнитель"));
        fields.add(simpleText("Дедлайн"));
        fields.add(singleSelect("Статус", List.of("todo", "in-progress", "done")));
        return fields;
    }

    private static Map<String, Object> simpleText(String name) {
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("name", name);
        f.put("type", "SingleText");
        f.put("property", Map.of());
        return f;
    }

    private static Map<String, Object> dateField(String name) {
        Map<String, Object> prop = new LinkedHashMap<>();
        prop.put("dateFormat", "YYYY-MM-DD");
        prop.put("includeTime", false);
        prop.put("autoFill", false);
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("name", name);
        f.put("type", "DateTime");
        f.put("property", prop);
        return f;
    }

    private static Map<String, Object> singleSelect(String name, List<String> options) {
        List<Map<String, Object>> opts = new ArrayList<>();
        for (String o : options) opts.add(Map.of("name", o));
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("name", name);
        f.put("type", "SingleSelect");
        f.put("property", Map.of("options", opts));
        return f;
    }

    private String resolveRootUrl() {
        String candidate = (baseUrl == null || baseUrl.isBlank()) ? DEFAULT_BASE : baseUrl;
        // MWS_TABLES_BASE_URL historically includes the `/datasheets` suffix (the
        // records CRUD endpoint). For space-level calls like `/spaces/{id}/datasheets`
        // we need the shared root, so strip the trailing segment if present.
        return candidate.replaceAll("/datasheets/?$", "").replaceAll("/$", "");
    }

    private String resolveBase() {
        if (token == null || token.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "MWS_TABLES_TOKEN is not set");
        }
        return (baseUrl == null || baseUrl.isBlank()) ? DEFAULT_BASE : baseUrl.replaceAll("/$", "");
    }

    private JsonNode doGet(URI uri) {
        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(45))
                .header("Accept", "application/json")
                .header("Authorization", "Bearer " + token)
                .GET()
                .build();
        try {
            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 400) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY, "MWS Tables HTTP " + res.statusCode() + ": " + truncate(res.body(), 500));
            }
            return objectMapper.readTree(res.body());
        } catch (IOException | InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "MWS Tables request failed: " + e.getMessage());
        }
    }

    private boolean useMock() {
        return mockTables || token == null || token.isBlank();
    }

    private List<TableSummaryDto> parseCatalogOrDefault() {
        List<TableSummaryDto> parsed = parseCatalogJson();
        if (!parsed.isEmpty()) {
            return parsed;
        }
        return List.of(
                new TableSummaryDto("demo-products", "Демо: товары", "demo-view"),
                new TableSummaryDto("demo-tasks", "Демо: задачи", "demo-view"));
    }

    private List<TableSummaryDto> parseCatalogJson() {
        if (tableCatalogJson == null || tableCatalogJson.isBlank()) {
            return List.of();
        }
        try {
            JsonNode arr = objectMapper.readTree(tableCatalogJson);
            if (!arr.isArray()) {
                return List.of();
            }
            List<TableSummaryDto> out = new ArrayList<>();
            for (JsonNode n : arr) {
                if (!n.has("id")) {
                    continue;
                }
                String id = n.get("id").asText();
                String name = n.has("name") ? n.get("name").asText() : id;
                String dv = n.has("defaultViewId") && !n.get("defaultViewId").isNull()
                        ? n.get("defaultViewId").asText()
                        : null;
                out.add(new TableSummaryDto(id, name, dv));
            }
            return out;
        } catch (Exception e) {
            return List.of();
        }
    }

    private JsonNode mockRecordsPayload(String tableId) {
        try {
            String body =
                    switch (tableId) {
                        case "demo-tasks" ->
                                """
                                {"data":{"records":[
                                  {"recordId":"r1","fields":{"Задача":"Сделать wiki","Статус":"В работе","Приоритет":"P1"}},
                                  {"recordId":"r2","fields":{"Задача":"Интеграция MWS","Статус":"Готово","Приоритет":"P0"}}
                                ]}}""";
                        default ->
                                """
                                {"data":{"records":[
                                  {"recordId":"p1","fields":{"Название":"Книга A","Цена":1200,"Кол-во":3}},
                                  {"recordId":"p2","fields":{"Название":"Книга B","Цена":890,"Кол-во":12}}
                                ]}}""";
                    };
            return objectMapper.readTree(body);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "mock parse");
        }
    }

    private JsonNode mockFieldsPayload(String tableId) {
        try {
            String body = switch (tableId) {
                case "demo-tasks" -> """
                        {"data":{"fields":[
                          {"id":"f1","name":"Задача","type":"SingleLineText"},
                          {"id":"f2","name":"Статус","type":"SingleSelect"},
                          {"id":"f3","name":"Приоритет","type":"SingleSelect"}
                        ]}}""";
                default -> """
                        {"data":{"fields":[
                          {"id":"f1","name":"Название","type":"SingleLineText"},
                          {"id":"f2","name":"Цена","type":"Number"},
                          {"id":"f3","name":"Кол-во","type":"Number"}
                        ]}}""";
            };
            return objectMapper.readTree(body);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "mock parse");
        }
    }

    private JsonNode mockViewsPayload(String tableId) {
        try {
            String body = """
                    {"data":{"views":[
                      {"id":"demo-view","name":"Все записи","type":"Grid"},
                      {"id":"demo-kanban","name":"Kanban","type":"Kanban"}
                    ]}}""";
            return objectMapper.readTree(body);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "mock parse");
        }
    }

    private JsonNode mockCreateResponse(List<Map<String, Object>> rows) {
        try {
            List<Map<String, Object>> out = new ArrayList<>();
            long ts = System.currentTimeMillis();
            for (int i = 0; i < rows.size(); i++) {
                out.add(Map.of(
                        "recordId", "mock-" + ts + "-" + i,
                        "fields", rows.get(i)));
            }
            String body = objectMapper.writeValueAsString(Map.of(
                    "data", Map.of("records", out)));
            return objectMapper.readTree(body);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "mock parse");
        }
    }

    private JsonNode mockUpdateResponse(String recordId, JsonNode fields) {
        try {
            String body = "{\"data\":{\"records\":[{\"recordId\":\"" + recordId + "\",\"fields\":" + objectMapper.writeValueAsString(fields) + "}]}}";
            return objectMapper.readTree(body);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "mock parse");
        }
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return "";
        }
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }
}
