package com.wikilive.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.wikilive.model.CollabState;
import com.wikilive.repo.CollabStateRepository;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@ExtendWith(MockitoExtension.class)
class CollabControllerTest {

    @Mock
    private CollabStateRepository repo;

    @InjectMocks
    private CollabController controller;

    @Test
    void loadReturnsPersistedBytes() {
        byte[] snapshot = "yjs-snapshot-bytes".getBytes(StandardCharsets.UTF_8);
        CollabState state = new CollabState();
        state.setDocumentName("wikilive-page-1");
        state.setYjsState(snapshot);
        when(repo.findById("wikilive-page-1")).thenReturn(Optional.of(state));

        ResponseEntity<byte[]> res = controller.load("wikilive-page-1");

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(res.getBody()).isEqualTo(snapshot);
    }

    @Test
    void loadReturnsNoContentWhenMissing() {
        when(repo.findById("unknown")).thenReturn(Optional.empty());

        ResponseEntity<byte[]> res = controller.load("unknown");

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(res.getBody()).isNull();
    }

    @Test
    void storeCreatesNewRowWhenDocumentMissing() {
        byte[] snapshot = new byte[]{1, 2, 3, 4, 5};
        when(repo.findById("wikilive-page-2")).thenReturn(Optional.empty());

        controller.store("wikilive-page-2", snapshot);

        ArgumentCaptor<CollabState> captor = ArgumentCaptor.forClass(CollabState.class);
        verify(repo).save(captor.capture());
        CollabState saved = captor.getValue();
        assertThat(saved.getDocumentName()).isEqualTo("wikilive-page-2");
        assertThat(saved.getYjsState()).isEqualTo(snapshot);
    }

    @Test
    void storeOverwritesExistingSnapshot() {
        byte[] oldSnapshot = new byte[]{9, 9, 9};
        byte[] newSnapshot = new byte[]{1, 2, 3, 4};
        CollabState existing = new CollabState();
        existing.setDocumentName("wikilive-page-3");
        existing.setYjsState(oldSnapshot);
        when(repo.findById("wikilive-page-3")).thenReturn(Optional.of(existing));

        controller.store("wikilive-page-3", newSnapshot);

        ArgumentCaptor<CollabState> captor = ArgumentCaptor.forClass(CollabState.class);
        verify(repo).save(captor.capture());
        assertThat(captor.getValue().getYjsState()).isEqualTo(newSnapshot);
        assertThat(captor.getValue().getYjsState()).isNotEqualTo(oldSnapshot);
    }

    @Test
    void deleteRemovesRow() {
        controller.delete("wikilive-page-4");

        verify(repo, times(1)).deleteById("wikilive-page-4");
        verify(repo, never()).save(any());
    }
}
