package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.ExtractTasksRequest;
import com.wikilive.dto.ExtractTasksResponse;
import com.wikilive.dto.TableSummaryDto;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ExtractTasksServiceTest {

    private final ObjectMapper om = new ObjectMapper();

    @Mock private AiService ai;
    @Mock private TablesProxyService tables;

    private ExtractTasksService svc;

    @BeforeEach
    void init() {
        svc = new ExtractTasksService(ai, tables, om);
    }

    private String tasksFieldsJson() {
        return """
                {"data":{"fields":[
                  {"id":"f1","name":"Задача","type":"SingleLineText"},
                  {"id":"f2","name":"Ответственный","type":"SingleLineText"},
                  {"id":"f3","name":"Срок","type":"Date"},
                  {"id":"f4","name":"Статус","type":"SingleSelect"}
                ]}}""";
    }

    @Test
    void happyPathExtractsTwoTasks() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Задачи спринта", "v1")));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn("""
                {"tasks":[
                  {"title":"Подготовить отчёт по Q3","assignee":"Alice","dueDate":"до пятницы","sourceText":"Alice: подготовлю отчёт по Q3 до пятницы"},
                  {"title":"Согласовать бюджет","assignee":null,"dueDate":null,"sourceText":"Нужно согласовать бюджет"}
                ]}""");

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest(
                "Митинг 10 ноября. Alice: подготовлю отчёт по Q3 до пятницы. Нужно согласовать бюджет.",
                "tasks", null, null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.tableId()).isEqualTo("tasks");
        assertThat(res.tableName()).isEqualTo("Задачи спринта");
        assertThat(res.suggestions()).hasSize(2);
        assertThat(res.suggestions().get(0).title()).isEqualTo("Подготовить отчёт по Q3");
        assertThat(res.suggestions().get(0).assignee()).isEqualTo("Alice");
        assertThat(res.suggestions().get(0).dueDate()).isEqualTo("до пятницы");
        assertThat(res.suggestions().get(1).assignee()).isNull();
        assertThat(res.suggestions().get(1).dueDate()).isNull();
        assertThat(res.fieldMapping().titleField()).isEqualTo("Задача");
        assertThat(res.fieldMapping().assigneeField()).isEqualTo("Ответственный");
        assertThat(res.fieldMapping().dueDateField()).isEqualTo("Срок");
        assertThat(res.error()).isNull();
    }

    @Test
    void honoursExplicitFieldMappingHints() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("custom", "Кастомная", null)));
        when(tables.fetchFields("custom")).thenReturn(om.readTree("""
                {"data":{"fields":[
                  {"id":"f1","name":"Summary","type":"SingleLineText"},
                  {"id":"f2","name":"Owner","type":"SingleLineText"},
                  {"id":"f3","name":"Deadline","type":"Date"}
                ]}}"""));
        when(ai.chatJson(anyString(), anyString())).thenReturn("""
                {"tasks":[{"title":"Сделать","assignee":"Bob","dueDate":"завтра","sourceText":"Bob сделает это завтра"}]}""");

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest(
                "Bob сделает это завтра.", "custom", "Summary", "Owner", "Deadline"));

        assertThat(res.ok()).isTrue();
        assertThat(res.fieldMapping().titleField()).isEqualTo("Summary");
        assertThat(res.fieldMapping().assigneeField()).isEqualTo("Owner");
        assertThat(res.fieldMapping().dueDateField()).isEqualTo("Deadline");
    }

    @Test
    void fallsBackToFirstFieldWhenNoSynonymMatches() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("weird", "Странная", null)));
        when(tables.fetchFields("weird")).thenReturn(om.readTree("""
                {"data":{"fields":[
                  {"id":"f1","name":"zzz_subject","type":"SingleLineText"}
                ]}}"""));
        when(ai.chatJson(anyString(), anyString())).thenReturn("""
                {"tasks":[{"title":"x","assignee":null,"dueDate":null,"sourceText":"x"}]}""");

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("любой текст", "weird", null, null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.fieldMapping().titleField()).isEqualTo("zzz_subject");
        assertThat(res.fieldMapping().assigneeField()).isEqualTo("zzz_subject");
    }

    @Test
    void stripsMarkdownCodeFencesFromLlmResponse() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Tasks", null)));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn("""
                ```json
                {"tasks":[{"title":"X","assignee":null,"dueDate":null,"sourceText":"X в тексте"}]}
                ```""");

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("любой", "tasks", null, null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.suggestions()).hasSize(1);
        assertThat(res.suggestions().get(0).title()).isEqualTo("X");
    }

    @Test
    void nullStringAndBlankAreNormalisedToNull() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Tasks", null)));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn("""
                {"tasks":[
                  {"title":"A","assignee":"null","dueDate":"   ","sourceText":"..."},
                  {"title":"B","assignee":"","dueDate":null,"sourceText":"..."}
                ]}""");

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("text", "tasks", null, null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.suggestions()).hasSize(2);
        assertThat(res.suggestions().get(0).assignee()).isNull();
        assertThat(res.suggestions().get(0).dueDate()).isNull();
        assertThat(res.suggestions().get(1).assignee()).isNull();
        assertThat(res.suggestions().get(1).dueDate()).isNull();
    }

    @Test
    void skipsTasksWithBlankTitle() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Tasks", null)));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn("""
                {"tasks":[
                  {"title":"  ","assignee":null,"dueDate":null,"sourceText":"."},
                  {"title":"Реальная задача","assignee":null,"dueDate":null,"sourceText":"."}
                ]}""");

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("text", "tasks", null, null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.suggestions()).hasSize(1);
        assertThat(res.suggestions().get(0).title()).isEqualTo("Реальная задача");
    }

    @Test
    void emptyTasksArrayIsOkButEmpty() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Tasks", null)));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn("{\"tasks\":[]}");

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("Просто описание без задач.", "tasks", null, null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.suggestions()).isEmpty();
        assertThat(res.error()).isNull();
    }

    @Test
    void clampsSuggestionsTo25() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Tasks", null)));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        StringBuilder raw = new StringBuilder("{\"tasks\":[");
        for (int i = 0; i < 40; i++) {
            if (i > 0) raw.append(",");
            raw.append("{\"title\":\"T").append(i)
                    .append("\",\"assignee\":null,\"dueDate\":null,\"sourceText\":\".\"}");
        }
        raw.append("]}");
        when(ai.chatJson(anyString(), anyString())).thenReturn(raw.toString());

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("40 задач", "tasks", null, null, null));

        assertThat(res.ok()).isTrue();
        assertThat(res.suggestions()).hasSize(25);
    }

    @Test
    void blankTextFailsWithoutCallingAi() {
        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("   ", "tasks", null, null, null));
        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("пустой текст");
    }

    @Test
    void nullRequestFailsGracefully() {
        ExtractTasksResponse res = svc.extract(null);
        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("пустой");
    }

    @Test
    void disabledAiReturnsOkFalse() {
        when(ai.isEnabled()).thenReturn(false);

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("встреча", "tasks", null, null, null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("AI отключён");
    }

    @Test
    void unknownTableFailsCleanly() {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("other", "Other", null)));

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("текст", "missing", null, null, null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("таблица не найдена");
    }

    @Test
    void invalidLlmJsonFails() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("tasks", "Tasks", null)));
        when(tables.fetchFields("tasks")).thenReturn(om.readTree(tasksFieldsJson()));
        when(ai.chatJson(anyString(), anyString())).thenReturn("I cannot comply.");

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("text", "tasks", null, null, null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("невалидный JSON");
    }

    @Test
    void tableWithoutFieldsFailsMapping() throws Exception {
        when(ai.isEnabled()).thenReturn(true);
        when(tables.listTables()).thenReturn(List.of(new TableSummaryDto("empty", "Empty", null)));
        when(tables.fetchFields("empty")).thenReturn(om.readTree("{\"data\":{\"fields\":[]}}"));

        ExtractTasksResponse res = svc.extract(new ExtractTasksRequest("text", "empty", null, null, null));

        assertThat(res.ok()).isFalse();
        assertThat(res.error()).contains("поле-заголовок");
    }
}
