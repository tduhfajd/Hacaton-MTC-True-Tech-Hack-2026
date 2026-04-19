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
import java.util.List;
import java.util.Map;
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

    public TablesProxyService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public List<TableSummaryDto> listTables() {
        if (useMock()) {
            return parseCatalogOrDefault();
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
