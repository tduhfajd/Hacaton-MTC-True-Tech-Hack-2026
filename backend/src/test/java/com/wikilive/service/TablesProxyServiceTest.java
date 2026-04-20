package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.groups.Tuple.tuple;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.TableSummaryDto;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

class TablesProxyServiceTest {

    @Test
    void listTablesFallsBackToConfiguredCatalogWhenLiveDiscoveryFails() {
        TablesProxyService service = new TablesProxyService(new ObjectMapper());
        ReflectionTestUtils.setField(service, "mockTables", false);
        ReflectionTestUtils.setField(service, "token", "token");
        ReflectionTestUtils.setField(service, "spaceId", "space-1");
        ReflectionTestUtils.setField(service, "baseUrl", "http://127.0.0.1:9/fusion/v1/datasheets");
        ReflectionTestUtils.setField(
                service,
                "tableCatalogJson",
                """
                [{"id":"catalog-1","name":"Каталог","defaultViewId":"view-1"}]
                """);

        List<TableSummaryDto> tables = service.listTables();

        assertThat(tables)
                .extracting(TableSummaryDto::id, TableSummaryDto::name)
                .containsExactly(tuple("catalog-1", "Каталог"));
    }

    @Test
    void createDatasheetInMockModeReturnsSyntheticIdAndIsListed() {
        TablesProxyService service = new TablesProxyService(new ObjectMapper());
        ReflectionTestUtils.setField(service, "mockTables", true);

        TableSummaryDto created = service.createDatasheet("Задачи: бэклог", "extract-tasks");

        assertThat(created.id()).startsWith("mock-table-");
        assertThat(created.name()).isEqualTo("Задачи: бэклог");

        List<TableSummaryDto> listed = service.listTables();
        assertThat(listed)
                .extracting(TableSummaryDto::id)
                .contains(created.id());
    }

    @Test
    void createDatasheetTrimsWhitespaceAndRejectsBlankName() {
        TablesProxyService service = new TablesProxyService(new ObjectMapper());
        ReflectionTestUtils.setField(service, "mockTables", true);

        TableSummaryDto created = service.createDatasheet("  Бэклог  ", "extract-tasks");
        assertThat(created.name()).isEqualTo("Бэклог");

        assertThatThrownBy(() -> service.createDatasheet("   ", "extract-tasks"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException err = (ResponseStatusException) ex;
                    assertThat(err.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(err.getReason()).contains("не должно быть пустым");
                });
    }

    @Test
    void createDatasheetRejectsUnknownTemplate() {
        TablesProxyService service = new TablesProxyService(new ObjectMapper());
        ReflectionTestUtils.setField(service, "mockTables", true);

        assertThatThrownBy(() -> service.createDatasheet("T", "mystery"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException err = (ResponseStatusException) ex;
                    assertThat(err.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(err.getReason()).contains("Неизвестный шаблон");
                });
    }

    @Test
    void buildTemplateSchemaProducesFieldsWithExplicitPropertyObjects() {
        // MWS Tables Fusion v1 rejects any field that doesn't carry a `property` object —
        // we regression-guard that invariant here because a missing `property` on any
        // field gives a noisy 400 right when the user hits "Создать таблицу".
        TablesProxyService service = new TablesProxyService(new ObjectMapper());

        Map<String, Object> schema = service.buildTemplateSchema("extract-tasks", "Мой бэклог");
        assertThat(schema).containsKeys("name", "fields");
        assertThat(schema.get("name")).isEqualTo("Мой бэклог");

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> fields = (List<Map<String, Object>>) schema.get("fields");
        assertThat(fields).hasSize(4);
        assertThat(fields).allSatisfy(f -> {
            assertThat(f).containsKeys("name", "type", "property");
            assertThat(f.get("property")).isNotNull();
        });
        assertThat(fields).extracting(f -> f.get("name"))
                .containsExactly("Задача", "Исполнитель", "Дедлайн", "Статус");
        assertThat(fields).extracting(f -> f.get("type"))
                .containsExactly("SingleText", "SingleText", "SingleText", "SingleSelect");
    }

    @Test
    void createDatasheetFailsWhenSpaceIdMissingInRealMode() {
        TablesProxyService service = new TablesProxyService(new ObjectMapper());
        ReflectionTestUtils.setField(service, "mockTables", false);
        ReflectionTestUtils.setField(service, "token", "token");
        ReflectionTestUtils.setField(service, "spaceId", "");

        assertThatThrownBy(() -> service.createDatasheet("Бэклог", "extract-tasks"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException err = (ResponseStatusException) ex;
                    assertThat(err.getStatusCode()).isEqualTo(HttpStatus.NOT_IMPLEMENTED);
                    assertThat(err.getReason()).contains("MWS_SPACE_ID");
                });
    }

    @Test
    void listTablesFailsHonestlyWhenLiveDiscoveryFailsWithoutFallback() {
        TablesProxyService service = new TablesProxyService(new ObjectMapper());
        ReflectionTestUtils.setField(service, "mockTables", false);
        ReflectionTestUtils.setField(service, "token", "token");
        ReflectionTestUtils.setField(service, "spaceId", "space-1");
        ReflectionTestUtils.setField(service, "baseUrl", "http://127.0.0.1:9/fusion/v1/datasheets");
        ReflectionTestUtils.setField(service, "tableCatalogJson", "");

        assertThatThrownBy(service::listTables)
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException err = (ResponseStatusException) ex;
                    assertThat(err.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY);
                    assertThat(err.getReason()).contains("no fallback catalog is configured");
                });
    }
}
