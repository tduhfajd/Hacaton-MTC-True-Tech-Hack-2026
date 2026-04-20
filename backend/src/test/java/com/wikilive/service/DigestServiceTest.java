package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.DigestRequest;
import com.wikilive.dto.DigestRequest.TableRef;
import com.wikilive.dto.DigestResponse;
import com.wikilive.dto.TableSummaryDto;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class DigestServiceTest {

    private final ObjectMapper om = new ObjectMapper();

    @Mock private AiService ai;
    @Mock private TablesProxyService tables;

    private DigestService svc;

    @BeforeEach
    void init() {
        svc = new DigestService(ai, new TableSnapshotUtil(tables), om);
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
    void happyPathProducesThreeLists() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(
                new TableSummaryDto("tasks", "Задачи спринта", "v1")));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("""
                {
                  "overview": ["Всего 3 задачи: 2 в работе, 1 готово.", "P0 — 1, P1 — 1, P2 — 1."],
                  "needsAttention": ["P0 задача требует проверки."],
                  "recommendations": ["Рекомендую синхронизировать статусы."]
                }""");

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("tasks", null)), 24));

        assertThat(res.ok()).isTrue();
        assertThat(res.error()).isNull();
        assertThat(res.summary()).isNotNull();
        assertThat(res.summary().overview()).hasSize(2);
        assertThat(res.summary().overview().get(0)).contains("Всего 3 задачи");
        assertThat(res.summary().needsAttention()).hasSize(1);
        assertThat(res.summary().needsAttention().get(0)).contains("P0");
        assertThat(res.summary().recommendations()).hasSize(1);
    }

    @Test
    void acceptsLegacyChangedKeyForBackwardCompat() throws Exception {
        // Early prompt versions used "changed" — if the model falls back to that name
        // we still want to render the bullets instead of showing an empty panel.
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("""
                {"changed":["legacy bullet"],"needsAttention":[],"recommendations":[]}""");

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("tasks", null)), null));

        assertThat(res.ok()).isTrue();
        assertThat(res.summary().overview()).containsExactly("legacy bullet");
    }

    @Test
    void stripsMarkdownFences() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("""
                ```json
                {"overview":["x"],"needsAttention":[],"recommendations":[]}
                ```""");

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("tasks", null)), null));

        assertThat(res.ok()).isTrue();
        assertThat(res.summary().overview()).containsExactly("x");
    }

    @Test
    void trimsAndClampsBullets() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
                // 10 bullets → service must clamp к MAX_BULLETS_PER_GROUP (6).
                StringBuilder raw = new StringBuilder("{\"overview\":[");
                for (int i = 0; i < 10; i++) {
                    if (i > 0) raw.append(",");
                    raw.append("\"bullet ").append(i).append("\"");
                }
                raw.append("],\"needsAttention\":[],\"recommendations\":[\"  a  \",\"   \"]}");
                when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn(raw.toString());

                DigestResponse res = svc.buildDigest(new DigestRequest(
                        List.of(new TableRef("tasks", null)), null));

                assertThat(res.ok()).isTrue();
                assertThat(res.summary().overview()).hasSize(6);
        assertThat(res.summary().recommendations()).containsExactly("a");
    }

    @Test
    void aiDisabledReturnsOkFalse() {
        when(ai.isEnabled()).thenReturn(false);

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("tasks", null)), null));

        assertThat(res.ok()).isFalse();
        assertThat(res.summary()).isNull();
        assertThat(res.error()).contains("AI отключён");
    }

    @Test
    void noTablesReturnsOkFalse() {
        when(ai.isEnabled()).thenReturn(true);

        DigestResponse res = svc.buildDigest(new DigestRequest(List.of(), null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("нет встроенных таблиц");
    }

    @Test
    void nullRequestReturnsOkFalse() {
        when(ai.isEnabled()).thenReturn(true);

        DigestResponse res = svc.buildDigest(null);

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("нет встроенных таблиц");
    }

    @Test
    void unknownTableIdFailsCleanly() {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("other", "Other", null)));

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("missing", null)), null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("таблица не найдена");
    }

    @Test
    void salvagesBulletsFromTruncatedJson() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        // Simulate max_tokens cut mid-way через второй массив — нет закрывающих `]}`,
        // но два первых bullet'а changed и один bullet needsAttention должны быть спасены.
        String truncated =
                "{\"overview\":[\"Всего 5 задач, 3 в работе.\",\"P0 — одна, P1 — две.\""
                        + ",\"Владельцы равномерно";
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn(truncated);

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("tasks", null)), null));

        assertThat(res.ok()).isTrue();
        assertThat(res.summary().overview()).containsExactly(
                "Всего 5 задач, 3 в работе.",
                "P0 — одна, P1 — две.");
        assertThat(res.summary().needsAttention()).isEmpty();
        assertThat(res.summary().recommendations()).isEmpty();
    }

    @Test
    void invalidLlmJsonFails() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenReturn("sorry, busy");

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("tasks", null)), null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("невалидный JSON");
    }

    @Test
    void emptyAllArraysReturnsOkFalse() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt()))
                .thenReturn("{\"changed\":[],\"needsAttention\":[],\"recommendations\":[]}");

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("tasks", null)), null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("недостаточно данных");
    }

    @Test
    void tablesProxyFailurePropagatesAsOkFalse() {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenThrow(new RuntimeException("HTTP 502"));

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("tasks", null)), null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("не удалось получить данные таблицы");
        assertThat(res.error()).contains("Задачи");
    }

    @Test
    void passesMaxTokensBudgetToAi() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt()))
                .thenReturn("{\"changed\":[\"x\"],\"needsAttention\":[],\"recommendations\":[]}");

        svc.buildDigest(new DigestRequest(List.of(new TableRef("tasks", null)), 48));

        verify(ai).chatJson(anyString(), anyString(), eq(2200));
    }

    @Test
    void passesTimeWindowHintIntoPayload() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "T", null)));
        when(tables.fetchRecords(eq("tasks"), nullable(String.class), anyInt()))
                .thenReturn(om.readTree(tasksRecordsJson()));
        when(ai.chatJson(anyString(), anyString(), anyInt())).thenAnswer(inv -> {
            String payload = inv.getArgument(1);
            assertThat(payload).contains("\"timeWindowHours\":72");
            return "{\"changed\":[\"x\"],\"needsAttention\":[],\"recommendations\":[]}";
        });

        DigestResponse res = svc.buildDigest(new DigestRequest(
                List.of(new TableRef("tasks", null)), 72));

        assertThat(res.ok()).isTrue();
    }
}
