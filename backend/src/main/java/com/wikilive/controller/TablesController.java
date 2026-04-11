package com.wikilive.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.wikilive.dto.TableSummaryDto;
import com.wikilive.service.TablesProxyService;
import java.util.List;
import org.springframework.web.bind.annotation.*;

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
}
