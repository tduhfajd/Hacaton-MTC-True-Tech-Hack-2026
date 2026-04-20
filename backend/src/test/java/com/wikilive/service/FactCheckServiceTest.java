package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.FactCheckRequest;
import com.wikilive.dto.FactCheckRequest.TableRef;
import com.wikilive.dto.FactCheckResponse;
import com.wikilive.dto.TableSummaryDto;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class FactCheckServiceTest {

    private final ObjectMapper om = new ObjectMapper();

    @Mock private AiService ai;
    @Mock private TablesProxyService tables;

    private FactCheckService svc;

    @BeforeEach
    void init() {
        svc = new FactCheckService(ai, new TableSnapshotUtil(tables), om);
    }

    private String tasksRecordsJson() {
        return """
                {"data":{"records":[
                  {"recordId":"r1","fields":{"Задача":"Сделать wiki","Статус":"В работе","Приоритет":"P1"}},
                  {"recordId":"r2","fields":{"Задача":"Интеграция MWS","Статус":"Готово","Приоритет":"P0"}},
                  {"recordId":"r3","fields":{"Задача":"UI полировка","Статус":"В работе","Приоритет":"P2"}}
                ]}}""";
    }

    @Test
    void happyPathFindsMismatch() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(
                new TableSummaryDto("tasks", "Задачи спринта", "v1")));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("""
                {"issues":[
                  {"claim":"10 задач","claimValue":"10","tableId":"tasks","field":null,
                   "tableValue":"3","isMismatch":true,"explanation":"В таблице 3 записи, а не 10"}
                ]}""");

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "В спринте 10 задач и все в работе.",
                List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isTrue();
        assertThat(res.issues()).hasSize(1);
        var issue = res.issues().get(0);
        assertThat(issue.claim()).isEqualTo("10 задач");
        assertThat(issue.claimValue()).isEqualTo("10");
        assertThat(issue.tableId()).isEqualTo("tasks");
        assertThat(issue.tableName()).isEqualTo("Задачи спринта");
        assertThat(issue.tableValue()).isEqualTo("3");
        assertThat(issue.isMismatch()).isTrue();
        assertThat(issue.explanation()).contains("3 записи");
        assertThat(res.error()).isNull();
    }

    @Test
    void happyPathNoMismatches() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("{\"issues\":[]}");

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "В спринте три задачи.",
                List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isTrue();
        assertThat(res.issues()).isEmpty();
        assertThat(res.error()).isNull();
    }

    @Test
    void stripsMarkdownCodeFences() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("""
                ```json
                {"issues":[{"claim":"X","claimValue":"1","tableId":"tasks","field":null,"tableValue":"2","isMismatch":true,"explanation":"e"}]}
                ```""");

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "Фраза X в тексте.",
                List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isTrue();
        assertThat(res.issues()).hasSize(1);
    }

    @Test
    void dropsIssuesWithBlankClaim() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("""
                {"issues":[
                  {"claim":"  ","claimValue":"1","tableId":"tasks","tableValue":"2","isMismatch":true},
                  {"claim":"valid","claimValue":"1","tableId":"tasks","tableValue":"2","isMismatch":true}
                ]}""");

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "valid",
                List.of(new TableRef("tasks", null))));

        assertThat(res.issues()).hasSize(1);
        assertThat(res.issues().get(0).claim()).isEqualTo("valid");
    }

    @Test
    void dropsIssuesWithUnknownTableId() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("""
                {"issues":[
                  {"claim":"A","claimValue":"1","tableId":"hallucinated","tableValue":"2","isMismatch":true},
                  {"claim":"B","claimValue":"1","tableId":"tasks","tableValue":"2","isMismatch":false}
                ]}""");

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "A and B",
                List.of(new TableRef("tasks", null))));

        assertThat(res.issues()).hasSize(1);
        assertThat(res.issues().get(0).claim()).isEqualTo("B");
        assertThat(res.issues().get(0).tableId()).isEqualTo("tasks");
    }

    @Test
    void clampsIssuesTo30() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        StringBuilder raw = new StringBuilder("{\"issues\":[");
        for (int i = 0; i < 50; i++) {
            if (i > 0) raw.append(",");
            raw.append("{\"claim\":\"c").append(i)
                    .append("\",\"tableId\":\"tasks\",\"tableValue\":\"v\",\"isMismatch\":true}");
        }
        raw.append("]}");
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn(raw.toString());

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "много фраз", List.of(new TableRef("tasks", null))));

        assertThat(res.issues()).hasSize(30);
    }

    @Test
    void filtersSnapshotByFieldHints() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenAnswer(inv -> {
            String payload = inv.getArgument(1);
            assertThat(payload).contains("\"Статус\"");
            assertThat(payload).doesNotContain("\"Приоритет\"");
            assertThat(payload).doesNotContain("\"Задача\"");
            return "{\"issues\":[]}";
        });

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "Все задачи в работе.",
                List.of(new TableRef("tasks", List.of("Статус")))));

        assertThat(res.ok()).isTrue();
    }

    @Test
    void nullRequestFailsGracefully() {
        FactCheckResponse res = svc.check(null);
        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("пустой текст");
    }

    @Test
    void blankTextFailsBeforeAiCall() {
        FactCheckResponse res = svc.check(new FactCheckRequest(
                "  ", List.of(new TableRef("tasks", null))));
        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("пустой текст");
    }

    @Test
    void disabledAiReturnsOkFalse() {
        when(ai.isEnabled()).thenReturn(false);

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "В спринте 10 задач.", List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("AI отключён");
    }

    @Test
    void noTablesFails() {
        when(ai.isEnabled()).thenReturn(true);

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "В спринте 10 задач.", List.of()));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("нет встроенных таблиц");
    }

    @Test
    void unknownTableIdFailsCleanly() {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("other", "Other", null)));

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "Текст.", List.of(new TableRef("missing", null))));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("таблица не найдена");
    }

    @Test
    void passesLargerMaxTokensBudgetToAi() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("{\"issues\":[]}");

        svc.check(new FactCheckRequest("Текст.", List.of(new TableRef("tasks", null))));

        verify(ai).chatJson(anyString(), anyString(), eq(2000));
    }

    @Test
    void recoversIssuesFromTruncatedJson() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        // Simulates MWS GPT hitting max_tokens mid-object: first two issues are
        // fully formed, the third is cut halfway through, the closing ]} is missing.
        String truncated = "{\"issues\":[\n"
                + "  {\"claim\":\"5 задач\",\"claimValue\":\"5\",\"tableId\":\"tasks\","
                + "\"field\":null,\"tableValue\":\"3\",\"isMismatch\":true,\"explanation\":\"a\"},\n"
                + "  {\"claim\":\"20 закрыто\",\"claimValue\":\"20\",\"tableId\":\"tasks\","
                + "\"field\":null,\"tableValue\":\"1\",\"isMismatch\":true,\"explanation\":\"b\"},\n"
                + "  {\"claim\":\"оборв";
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn(truncated);

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "В спринте 5 задач, 20 закрыто, остальное оборвалось.",
                List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isTrue();
        assertThat(res.issues()).hasSize(2);
        assertThat(res.issues().get(0).claim()).isEqualTo("5 задач");
        assertThat(res.issues().get(1).claim()).isEqualTo("20 закрыто");
        assertThat(res.error()).isNull();
    }

    @Test
    void recoversFromFencedTruncatedJson() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        String truncated = "```json\n{\"issues\":[\n"
                + "  {\"claim\":\"a\",\"tableId\":\"tasks\",\"tableValue\":\"1\",\"isMismatch\":true},\n"
                + "  {\"claim\":\"b\",\"tableId\":\"tas";
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn(truncated);

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "a and b", List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isTrue();
        assertThat(res.issues()).hasSize(1);
        assertThat(res.issues().get(0).claim()).isEqualTo("a");
    }

    @Test
    void invalidLlmJsonFails() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("sorry, cannot");

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "Текст.", List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("невалидный JSON");
    }

    @Test
    void payloadCarriesTodayAndFieldTypesForOverdueChecks() throws Exception {
        // Regression: without "now"/"nowMs" the LLM has no way to evaluate
        // «просроченных задач нет», and without fieldTypes it can't tell an
        // epoch-ms deadline apart from a plain integer. We assert both are
        // wired through so overdue detection can actually work end-to-end.
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(tables.fetchFields(eq("tasks"))).thenReturn(om.readTree("""
                {"data":{"fields":[
                  {"name":"Задача","type":"SingleText"},
                  {"name":"Дедлайн","type":"DateTime"},
                  {"name":"Статус","type":"SingleSelect"}
                ]}}"""));
        when(ai.chatJson(any(), any(), any(Integer.class))).thenAnswer(inv -> {
            String payload = inv.getArgument(1);
            assertThat(payload).contains("\"now\"");
            assertThat(payload).contains("\"nowMs\"");
            assertThat(payload).contains("\"fieldTypes\"");
            assertThat(payload).contains("\"Дедлайн\":\"DateTime\"");
            return "{\"issues\":[]}";
        });

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "Просроченных задач нет.", List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isTrue();
    }

    @Test
    void derivedBlockCarriesOverdueAndLeaderPreComputed() throws Exception {
        // The LLM reliably botches multi-row arithmetic on 20+ rows — so we compute
        // overdue count and busiest assignee ourselves and feed the answer as a hard
        // fact. This test pins the contract: given a realistic mix of rows (some
        // overdue in-progress, some done) the derived block contains accurate counts
        // and example titles, ready for the LLM to verify prose against.
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        long nowMs = System.currentTimeMillis();
        long past = nowMs - 7L * 24 * 3600 * 1000; // a week ago
        long future = nowMs + 7L * 24 * 3600 * 1000; // a week ahead
        String records = String.format(java.util.Locale.ROOT, """
                {"data":{"records":[
                  {"recordId":"r1","fields":{"Задача":"Настройка","Исполнитель":"Вадим","Дедлайн":%d,"Статус":"done"}},
                  {"recordId":"r2","fields":{"Задача":"Пагинация","Исполнитель":"Макс","Дедлайн":%d,"Статус":"in-progress"}},
                  {"recordId":"r3","fields":{"Задача":"Импорт","Исполнитель":"Вадим","Дедлайн":%d,"Статус":"in-progress"}},
                  {"recordId":"r4","fields":{"Задача":"Полировка","Исполнитель":"Вадим","Дедлайн":%d,"Статус":"todo"}}
                ]}}""", past, past, past, future);
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(records));
        when(tables.fetchFields(eq("tasks"))).thenReturn(om.readTree("""
                {"data":{"fields":[
                  {"name":"Задача","type":"SingleText"},
                  {"name":"Исполнитель","type":"SingleText"},
                  {"name":"Дедлайн","type":"DateTime"},
                  {"name":"Статус","type":"SingleSelect"}
                ]}}"""));
        when(ai.chatJson(any(), any(), any(Integer.class))).thenAnswer(inv -> {
            String payload = inv.getArgument(1);
            // derived.overdue: 2 in-progress rows with past deadlines (r2, r3).
            // r1 is done → closed; r4's deadline is in the future → not overdue.
            assertThat(payload).contains("\"derived\"");
            assertThat(payload).contains("\"overdue\"");
            assertThat(payload).contains("\"count\":2");
            assertThat(payload).contains("Пагинация");
            assertThat(payload).contains("Импорт");
            // derived.topAssignee: Вадим has 3, Макс has 1.
            assertThat(payload).contains("\"topAssignee\"");
            assertThat(payload).contains("\"Вадим\"");
            // derived.statusBreakdown: 1 closed, 4 total.
            assertThat(payload).contains("\"closedCount\":1");
            assertThat(payload).contains("\"total\":4");
            return "{\"issues\":[]}";
        });

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "Просроченных задач нет. Больше всего задач на Максе.",
                List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isTrue();
    }

    @Test
    void tablesProxyFailurePropagatesAsOkFalse() {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenThrow(new RuntimeException("HTTP 502"));

        FactCheckResponse res = svc.check(new FactCheckRequest(
                "Текст.", List.of(new TableRef("tasks", null))));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("не удалось получить данные таблицы");
        assertThat(res.error()).contains("Задачи");
    }
}
