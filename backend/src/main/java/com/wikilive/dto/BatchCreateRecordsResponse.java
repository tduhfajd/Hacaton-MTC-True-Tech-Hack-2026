package com.wikilive.dto;

import java.util.List;
import java.util.Map;

/**
 * Result of batch row creation. {@code ok=false} is reserved for whole-batch failures
 * (bad tableId, proxy unreachable, auth). Individual row failures should surface inside
 * {@link #created} with {@code recordId=null} and a non-null {@code error} so the UI can
 * partially succeed — useful when one extracted task has a bad dueDate but the rest are fine.
 */
public record BatchCreateRecordsResponse(
        boolean ok,
        String tableId,
        int createdCount,
        List<Created> created,
        String error) {

    public record Created(
            String clientRef,
            String recordId,
            Map<String, Object> fields,
            String error) {}
}
