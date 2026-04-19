package com.wikilive.dto;

import java.util.List;
import java.util.Map;

/**
 * Input for {@code POST /api/tables/{tableId}/rows/batch}. A thin pass-through to MWS Tables'
 * "create records" endpoint plus a {@code clientRef} per row so the UI can correlate the
 * resulting {@code recordId}s back to the original text spans it highlighted. Values are kept
 * as {@code Map<String,Object>} because MWS Tables accepts string / number / single-select
 * payloads per field and we do not want to lose type fidelity by forcing strings.
 */
public record BatchCreateRecordsRequest(List<Row> records) {

    public record Row(Map<String, Object> fields, String clientRef) {}
}
