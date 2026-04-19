package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.BindingEvaluateRequest.BindingClauseDto;
import com.wikilive.dto.BindingEvaluateRequest.BindingFilterDto;
import com.wikilive.dto.BindingEvaluateRequest.BindingQueryDto;
import com.wikilive.dto.BindingEvaluateResponse.BindingResult;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class BindingEvaluationServiceTest {

    private final ObjectMapper om = new ObjectMapper();

    @Mock private TablesProxyService tables;
    @InjectMocks private BindingEvaluationService service;

    @BeforeEach
    void reset() {
        service.invalidateCacheForTest();
    }

    private JsonNode tasksPayload() throws Exception {
        return om.readTree("""
                {"data":{"records":[
                  {"recordId":"r1","fields":{"title":"A","status":"todo","priority":1,"hours":3}},
                  {"recordId":"r2","fields":{"title":"B","status":"todo","priority":2,"hours":5}},
                  {"recordId":"r3","fields":{"title":"C","status":"done","priority":0,"hours":8}}
                ]}}""");
    }

    @Test
    void countAllReturnsTotal() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingResult r = service.evaluate(List.of(new BindingQueryDto("tasks", "count", null, null))).get(0);
        assertThat(r.ok()).isTrue();
        assertThat(r.value()).isEqualTo(3);
        assertThat(r.matchedRecords()).isEqualTo(3);
    }

    @Test
    void countWithEqFilter() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingFilterDto filter = new BindingFilterDto(List.of(new BindingClauseDto("status", "=", "todo")), "and");
        BindingResult r = service.evaluate(List.of(new BindingQueryDto("tasks", "count", null, filter))).get(0);
        assertThat(r.ok()).isTrue();
        assertThat(r.value()).isEqualTo(2);
    }

    @Test
    void sumField() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingResult r = service.evaluate(List.of(new BindingQueryDto("tasks", "sum", "hours", null))).get(0);
        assertThat(r.ok()).isTrue();
        assertThat((double) r.value()).isEqualTo(16.0);
    }

    @Test
    void avgOfFilteredRows() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingFilterDto filter = new BindingFilterDto(List.of(new BindingClauseDto("status", "=", "todo")), "and");
        BindingResult r = service.evaluate(List.of(new BindingQueryDto("tasks", "avg", "hours", filter))).get(0);
        assertThat(r.ok()).isTrue();
        assertThat((double) r.value()).isEqualTo(4.0);
    }

    @Test
    void minMax() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingResult min = service.evaluate(List.of(new BindingQueryDto("tasks", "min", "priority", null))).get(0);
        BindingResult max = service.evaluate(List.of(new BindingQueryDto("tasks", "max", "priority", null))).get(0);
        assertThat((double) min.value()).isEqualTo(0.0);
        assertThat((double) max.value()).isEqualTo(2.0);
    }

    @Test
    void numericComparisonFilter() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingFilterDto filter = new BindingFilterDto(List.of(new BindingClauseDto("priority", ">=", 1)), "and");
        BindingResult r = service.evaluate(List.of(new BindingQueryDto("tasks", "count", null, filter))).get(0);
        assertThat(r.value()).isEqualTo(2);
    }

    @Test
    void valueReturnsFieldFromFirstFilteredRow() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingFilterDto filter = new BindingFilterDto(List.of(new BindingClauseDto("status", "=", "done")), "and");
        BindingResult r = service.evaluate(List.of(new BindingQueryDto("tasks", "value", "title", filter))).get(0);
        assertThat(r.ok()).isTrue();
        assertThat(r.value()).isEqualTo("C");
    }

    @Test
    void orFilterMatchesAnyClause() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingFilterDto filter = new BindingFilterDto(
                List.of(new BindingClauseDto("status", "=", "done"), new BindingClauseDto("priority", ">=", 2)),
                "or");
        BindingResult r = service.evaluate(List.of(new BindingQueryDto("tasks", "count", null, filter))).get(0);
        assertThat(r.value()).isEqualTo(2); // r2 (priority=2) and r3 (status=done)
    }

    @Test
    void unknownAggregationFails() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingResult r = service.evaluate(List.of(new BindingQueryDto("tasks", "median", "hours", null))).get(0);
        assertThat(r.ok()).isFalse();
        assertThat(r.error()).contains("median");
    }

    @Test
    void missingTableIdFailsFast() {
        BindingResult r = service.evaluate(List.of(new BindingQueryDto(null, "count", null, null))).get(0);
        assertThat(r.ok()).isFalse();
    }

    @Test
    void sumWithoutFieldFails() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        BindingResult r = service.evaluate(List.of(new BindingQueryDto("tasks", "sum", null, null))).get(0);
        assertThat(r.ok()).isFalse();
        assertThat(r.error()).contains("sum");
    }

    @Test
    void batchWithSameTableHitsUpstreamOnceViaCache() throws Exception {
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(tasksPayload());
        List<BindingResult> out = service.evaluate(List.of(
                new BindingQueryDto("tasks", "count", null, null),
                new BindingQueryDto("tasks", "sum", "hours", null),
                new BindingQueryDto("tasks", "count", null,
                        new BindingFilterDto(List.of(new BindingClauseDto("status", "=", "done")), "and"))));
        assertThat(out).allMatch(BindingResult::ok);
        // Crucial: batch must coalesce into a single upstream call — otherwise a page
        // with 20 binders would hammer MWS Tables 20x on every open.
        verify(tables, times(1)).fetchRecords(eq("tasks"), any(), anyInt());
    }

    @Test
    void emptyTableProducesSafeDefaults() throws Exception {
        JsonNode empty = om.readTree("{\"data\":{\"records\":[]}}");
        when(tables.fetchRecords(eq("empty"), any(), anyInt())).thenReturn(empty);
        List<BindingResult> out = service.evaluate(List.of(
                new BindingQueryDto("empty", "count", null, null),
                new BindingQueryDto("empty", "sum", "hours", null),
                new BindingQueryDto("empty", "min", "hours", null)));
        assertThat(out.get(0).value()).isEqualTo(0);
        assertThat((double) out.get(1).value()).isEqualTo(0.0);
        assertThat(out.get(2).value()).isNull();
    }
}
