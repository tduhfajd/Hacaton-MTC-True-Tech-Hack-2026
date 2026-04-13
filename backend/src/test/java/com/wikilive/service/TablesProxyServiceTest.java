package com.wikilive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.groups.Tuple.tuple;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wikilive.dto.TableSummaryDto;
import java.util.List;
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
