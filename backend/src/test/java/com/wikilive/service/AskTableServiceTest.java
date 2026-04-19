package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.AskTableRequest;
import com.wikilive.dto.AskTableResponse;
import com.wikilive.dto.TableSummaryDto;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AskTableServiceTest {

    private final ObjectMapper om = new ObjectMapper();

    @Mock private AiService ai;
    @Mock private TablesProxyService tables;

    private AskTableService svc;

    @BeforeEach
    void init() {
        svc = new AskTableService(ai, tables, om);
    }

    private String tasksRecordsJson() {
        return """
                {"data":{"records":[
                  {"recordId":"r1","fields":{"title":"A","status":"todo","priority":1,"hours":3}},
                  {"recordId":"r2","fields":{"title":"B","status":"todo","priority":2,"hours":5}},
                  {"recordId":"r3","fields":{"title":"C","status":"done","priority":0,"hours":8}}
                ]}}""";
    }

    private String tasksFieldsJson() {
        return """
                {"data":{"fields":[
                  {"id":"f1","name":"title","type":"SingleLineText"},
                  {"id":"f2","name":"status","type":"SingleSelect"},
                  {"id":"f3","name":"priority","type":"Number"},
                  {"id":"f4","name":"hours","type":"Number"}
                ]}}""";
    }

    @Test
    void happyPathFiltersByStatus() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "{\"filter\":{\"clauses\":[{\"field\":\"status\",\"op\":\"=\",\"value\":\"todo\"}],\"logic\":\"and\"},\"sort\":null}");

        AskTableResponse res = svc.ask(new AskTableRequest("все задачи в работе", null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.tableId()).isEqualTo("tasks");
        assertThat(res.matchedRecords()).isEqualTo(2);
        assertThat(res.records()).hasSize(2);
        assertThat(res.generatedQuery().filter().clauses()).hasSize(1);
        assertThat(res.generatedQuery().filter().clauses().get(0).field()).isEqualTo("status");
        assertThat(res.error()).isNull();
    }

    @Test
    void sortDescByNumericField() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "{\"filter\":{\"clauses\":[],\"logic\":\"and\"},\"sort\":{\"field\":\"hours\",\"direction\":\"desc\"}}");

        AskTableResponse res = svc.ask(new AskTableRequest("отсортируй по часам убывание", "tasks", null));

        assertThat(res.ok()).isTrue();
        assertThat(res.matchedRecords()).isEqualTo(3);
        assertThat(res.records().get(0).path("fields").path("hours").asInt()).isEqualTo(8);
        assertThat(res.records().get(2).path("fields").path("hours").asInt()).isEqualTo(3);
        assertThat(res.generatedQuery().sort().direction()).isEqualTo("desc");
    }

    @Test
    void stripsCodeFencesFromLlmResponse() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "```json\n{\"filter\":{\"clauses\":[{\"field\":\"status\",\"op\":\"=\",\"value\":\"done\"}],\"logic\":\"and\"}}\n```");

        AskTableResponse res = svc.ask(new AskTableRequest("готовые задачи", "tasks", null));

        assertThat(res.ok()).isTrue();
        assertThat(res.matchedRecords()).isEqualTo(1);
    }

    @Test
    void numericFilterGreaterThan() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "{\"filter\":{\"clauses\":[{\"field\":\"hours\",\"op\":\">\",\"value\":4}],\"logic\":\"and\"}}");

        AskTableResponse res = svc.ask(new AskTableRequest("задачи дольше 4 часов", "tasks", null));

        assertThat(res.ok()).isTrue();
        assertThat(res.matchedRecords()).isEqualTo(2);
    }

    @Test
    void orLogicAcrossClauses() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "{\"filter\":{\"clauses\":[" +
                "{\"field\":\"status\",\"op\":\"=\",\"value\":\"done\"}," +
                "{\"field\":\"priority\",\"op\":\">=\",\"value\":2}],\"logic\":\"or\"}}");

        AskTableResponse res = svc.ask(new AskTableRequest("готовые или высокого приоритета", "tasks", null));

        assertThat(res.ok()).isTrue();
        // r2 priority=2, r3 status=done
        assertThat(res.matchedRecords()).isEqualTo(2);
    }

    @Test
    void containsOperator() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "{\"filter\":{\"clauses\":[{\"field\":\"title\",\"op\":\"contains\",\"value\":\"a\"}],\"logic\":\"and\"}}");

        AskTableResponse res = svc.ask(new AskTableRequest("где буква а в названии", "tasks", null));
        assertThat(res.ok()).isTrue();
        // "A" contains "a" (case-insensitive)
        assertThat(res.matchedRecords()).isEqualTo(1);
    }

    @Test
    void invalidJsonReturnsError() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn("Sorry, I cannot do that");

        AskTableResponse res = svc.ask(new AskTableRequest("???", "tasks", null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("невалидный JSON");
        verify(tables, never()).fetchRecords(anyString(), any(), anyInt());
    }

    @Test
    void unknownFieldReturnsError() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "{\"filter\":{\"clauses\":[{\"field\":\"assignee\",\"op\":\"=\",\"value\":\"Alice\"}],\"logic\":\"and\"}}");

        AskTableResponse res = svc.ask(new AskTableRequest("задачи Alice", "tasks", null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("неизвестное поле");
        assertThat(res.error()).contains("assignee");
    }

    @Test
    void unknownSortFieldReturnsError() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "{\"filter\":{\"clauses\":[],\"logic\":\"and\"},\"sort\":{\"field\":\"nonexistent\",\"direction\":\"asc\"}}");

        AskTableResponse res = svc.ask(new AskTableRequest("сортируй по чему-то", "tasks", null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("неизвестное поле");
    }

    @Test
    void invalidOperatorReturnsError() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "{\"filter\":{\"clauses\":[{\"field\":\"status\",\"op\":\"REGEX\",\"value\":\"to.*\"}],\"logic\":\"and\"}}");

        AskTableResponse res = svc.ask(new AskTableRequest("regex", "tasks", null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("недопустимый оператор");
    }

    @Test
    void aiDisabledReturnsError() {
        when(ai.isEnabled()).thenReturn(false);

        AskTableResponse res = svc.ask(new AskTableRequest("что угодно", null, null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("AI отключён");
    }

    @Test
    void blankQuestionReturnsError() {
        AskTableResponse res = svc.ask(new AskTableRequest("   ", null, null));
        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("пустой вопрос");
    }

    @Test
    void autoPicksTableFromCatalogWhenMultiple() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(
                new TableSummaryDto("products", "Товары", "v1"),
                new TableSummaryDto("tasks", "Задачи", "v2")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(om.readTree(tasksRecordsJson()));

        when(ai.chatJson(anyString(), anyString()))
                .thenReturn("{\"tableId\":\"tasks\"}")
                .thenReturn("{\"filter\":{\"clauses\":[],\"logic\":\"and\"}}");

        AskTableResponse res = svc.ask(new AskTableRequest("все задачи", null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.tableId()).isEqualTo("tasks");
        assertThat(res.matchedRecords()).isEqualTo(3);
    }

    @Test
    void pickerFallbackToFirstOnGarbage() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(
                new TableSummaryDto("products", "Товары", "v1"),
                new TableSummaryDto("tasks", "Задачи", "v2")));
        when(tables.fetchFields("products")).thenReturn(om.readTree("""
                {"data":{"fields":[{"id":"f1","name":"title","type":"SingleLineText"}]}}"""));
        when(tables.fetchRecords(eq("products"), any(), anyInt())).thenReturn(om.readTree("""
                {"data":{"records":[{"recordId":"p1","fields":{"title":"X"}}]}}"""));

        when(ai.chatJson(anyString(), anyString()))
                .thenReturn("nonsense-garbage")
                .thenReturn("{\"filter\":{\"clauses\":[],\"logic\":\"and\"}}");

        AskTableResponse res = svc.ask(new AskTableRequest("покажи что-нибудь", null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.tableId()).isEqualTo("products");
    }

    @Test
    void emptyCatalogReturnsError() {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of());

        AskTableResponse res = svc.ask(new AskTableRequest("вопрос", null, null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("список таблиц пуст");
    }

    @Test
    void limitClampedAtTwoHundred() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(tables.fetchRecords(eq("tasks"), any(), anyInt())).thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn(
                "{\"filter\":{\"clauses\":[],\"logic\":\"and\"},\"limit\":5000}");

        AskTableResponse res = svc.ask(new AskTableRequest("все", "tasks", null));
        assertThat(res.ok()).isTrue();
        assertThat(res.generatedQuery().limit()).isEqualTo(200);
    }
}
