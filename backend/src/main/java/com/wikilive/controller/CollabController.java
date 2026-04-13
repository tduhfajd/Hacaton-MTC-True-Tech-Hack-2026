package com.wikilive.controller;

import com.wikilive.model.CollabState;
import com.wikilive.repo.CollabStateRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/collab")
public class CollabController {

    private final CollabStateRepository repo;

    public CollabController(CollabStateRepository repo) {
        this.repo = repo;
    }

    @GetMapping(value = "/{documentName}", produces = MediaType.APPLICATION_OCTET_STREAM_VALUE)
    public ResponseEntity<byte[]> load(@PathVariable String documentName) {
        return repo.findById(documentName)
                .map(s -> ResponseEntity.ok(s.getYjsState()))
                .orElse(ResponseEntity.noContent().build());
    }

    @PutMapping(value = "/{documentName}", consumes = MediaType.APPLICATION_OCTET_STREAM_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void store(@PathVariable String documentName, @RequestBody byte[] state) {
        CollabState s = repo.findById(documentName).orElseGet(() -> {
            CollabState n = new CollabState();
            n.setDocumentName(documentName);
            return n;
        });
        s.setYjsState(state);
        repo.save(s);
    }

    @DeleteMapping("/{documentName}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String documentName) {
        repo.deleteById(documentName);
    }
}
