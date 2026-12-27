package ru.vt.piudb.controllers;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.vt.piudb.service.CatalogService;

import java.io.IOException;

@RestController
public class CatalogController {
    private final CatalogService catalog;

    public CatalogController(CatalogService catalog) {
        this.catalog = catalog;
    }

    @GetMapping(value = "/api/catalog", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> catalog() throws IOException {
        var snapshot = catalog.snapshot();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .eTag(snapshot.etag())
                .body(snapshot.json());
    }
}
