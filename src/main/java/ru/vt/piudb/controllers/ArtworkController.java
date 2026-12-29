package ru.vt.piudb.controllers;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import ru.vt.piudb.service.ArtworkService;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Optional;

@Controller
@RequestMapping("/img")
public class ArtworkController {
    private static final CacheControl CACHE = CacheControl.maxAge(Duration.ofDays(1)).cachePublic();
    private static final MediaType AVIF = new MediaType("image", "avif");

    private final ArtworkService artwork;

    public ArtworkController(ArtworkService artwork) {
        this.artwork = artwork;
    }

    @GetMapping({"/{folder:card|card_big}/{filename}",
            "/{folder:card|card_big}/{mixId:[0-9]{1,9}}/{filename}",
            "/{folder:card|card_big}/{mixId:[0-9]{1,9}}/{series:[0-9]+\\.x}/{filename}"})
    public ResponseEntity<Resource> png(@PathVariable String folder, @PathVariable(required = false) Integer mixId,
                                        @PathVariable(required = false) String series,
                                        @PathVariable String filename) throws IOException {
        return image(artwork.png(mixId, series, filename, folder.equals("card_big")), MediaType.IMAGE_PNG);
    }

    @GetMapping({"/{folder:avif_card|avif_card_big}/{filename}",
            "/{folder:avif_card|avif_card_big}/{mixId:[0-9]{1,9}}/{filename}",
            "/{folder:avif_card|avif_card_big}/{mixId:[0-9]{1,9}}/{series:[0-9]+\\.x}/{filename}"})
    public ResponseEntity<Resource> avif(@PathVariable String folder, @PathVariable(required = false) Integer mixId,
                                         @PathVariable(required = false) String series,
                                         @PathVariable String filename) throws IOException {
        return image(artwork.avif(mixId, series, filename, folder.equals("avif_card_big")), AVIF);
    }

    private ResponseEntity<Resource> image(Optional<Path> file, MediaType type) throws IOException {
        if (file.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        var path = file.get();
        return ResponseEntity.ok()
                .contentType(type)
                .cacheControl(CACHE)
                .lastModified(Files.getLastModifiedTime(path).toMillis())
                .body(new FileSystemResource(path));
    }
}
