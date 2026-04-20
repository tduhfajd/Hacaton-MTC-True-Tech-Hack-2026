package com.wikilive.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.wikilive.dto.BatchCreateRecordsRequest;
import com.wikilive.dto.BatchCreateRecordsResponse;
import com.wikilive.dto.BatchCreateRecordsResponse.Created;
import com.wikilive.dto.CreateTableRequest;
import com.wikilive.dto.CreateTableResponse;
import com.wikilive.dto.TableSummaryDto;
import com.wikilive.service.TablesProxyService;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/tables")
public class TablesController {

    private final TablesProxyService tables;

    public TablesController(TablesProxyService tables) {
        this.tables = tables;
    }

    @GetMapping
    public List<TableSummaryDto> list() {
        return tables.listTables();
    }

    /**
     * Create a new datasheet from one of the predefined templates (currently only
     * {@code extract-tasks}). Returns {@code 200 OK} with {@code ok:false} on validation
     * failures so the {@code /extract-tasks} wizard can surface the error inline instead
     * of blowing up with a 5xx — same contract as {@code /api/ai/*} endpoints.
     */
    @PostMapping
    public CreateTableResponse create(@RequestBody CreateTableRequest req) {
        if (req == null) {
            return CreateTableResponse.failure("пустое тело запроса");
        }
        String template = req.templateOrDefault();
        try {
            TableSummaryDto created = tables.createDatasheet(req.name(), template);
            return CreateTableResponse.success(created.id(), created.name(), template);
        } catch (ResponseStatusException e) {
            return CreateTableResponse.failure(e.getReason());
        } catch (Exception e) {
            return CreateTableResponse.failure("внутренняя ошибка: " + e.getMessage());
        }
    }

    @GetMapping("/{tableId}/records")
    public JsonNode records(
            @PathVariable String tableId,
            @RequestParam(required = false) String viewId,
            @RequestParam(defaultValue = "50") int pageSize) {
        return tables.fetchRecords(tableId, viewId, pageSize);
    }

    @GetMapping("/{tableId}/fields")
    public JsonNode fields(@PathVariable String tableId) {
        return tables.fetchFields(tableId);
    }

    @GetMapping("/{tableId}/views")
    public JsonNode views(@PathVariable String tableId) {
        return tables.fetchViews(tableId);
    }

    @PutMapping("/{tableId}/rows/{recordId}")
    public JsonNode updateRow(
            @PathVariable String tableId,
            @PathVariable String recordId,
            @RequestBody JsonNode fields) {
        return tables.updateRecord(tableId, recordId, fields);
    }

    /**
     * Batch row creation used by the {@code /extract-tasks} wizard. Always returns 200 OK
     * with {@code ok=true|false} inside the payload so the UI can display partial results
     * next to each suggestion. {@code clientRef} is echoed back so the frontend can correlate
     * results with the in-memory suggestion list even when MWS returns records in a different
     * order.
     */
    @PostMapping("/{tableId}/rows/batch")
    public BatchCreateRecordsResponse createRowsBatch(
            @PathVariable String tableId,
            @RequestBody BatchCreateRecordsRequest req) {
        if (req == null || req.records() == null || req.records().isEmpty()) {
            return new BatchCreateRecordsResponse(false, tableId, 0, List.of(), "пустой список записей");
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        List<String> refs = new ArrayList<>();
        for (BatchCreateRecordsRequest.Row r : req.records()) {
            rows.add(r.fields() == null ? Map.of() : new LinkedHashMap<>(r.fields()));
            refs.add(r.clientRef());
        }
        JsonNode result;
        try {
            result = tables.createRecords(tableId, rows);
        } catch (ResponseStatusException e) {
            return new BatchCreateRecordsResponse(false, tableId, 0, List.of(), e.getReason());
        } catch (Exception e) {
            return new BatchCreateRecordsResponse(false, tableId, 0, List.of(),
                    "внутренняя ошибка: " + e.getMessage());
        }
        List<Created> created = new ArrayList<>();
        JsonNode arr = result == null ? null : result.path("data").path("records");
        if (arr != null && arr.isArray()) {
            int i = 0;
            for (JsonNode node : arr) {
                String ref = i < refs.size() ? refs.get(i) : null;
                String recordId = node.path("recordId").asText(null);
                Map<String, Object> fields = new LinkedHashMap<>();
                JsonNode f = node.path("fields");
                if (f.isObject()) f.fields().forEachRemaining(e -> fields.put(e.getKey(), e.getValue()));
                created.add(new Created(ref, recordId, fields, null));
                i++;
            }
        }
        return new BatchCreateRecordsResponse(true, tableId, created.size(), created, null);
    }
}
