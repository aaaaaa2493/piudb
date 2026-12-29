package ru.vt.piudb.service;

import org.springframework.stereotype.Service;
import ru.vt.piudb.dto.Catalog.Mix;
import ru.vt.piudb.repository.ArtworkRepository;

import java.io.IOException;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

@Service
public class ArtworkService {
    private final ArtworkRepository artwork;
    private final Map<Integer, Mix> mixes = new HashMap<>();

    public ArtworkService(CatalogService catalog, ArtworkRepository artwork) {
        this.artwork = artwork;
        catalog.mixes().forEach(mix -> mixes.put(mix.id(), mix));
    }

    public Optional<Path> avif(Integer mixId, String filename, boolean large) throws IOException {
        var mix = mixes.get(mixId);
        if (mixId != null && mix == null) {
            return Optional.empty();
        }
        return artwork.avif(mix == null ? null : mix.name(), filename, large);
    }

    public Optional<Path> png(Integer mixId, String filename, boolean large) throws IOException {
        if (mixId != null && !mixes.containsKey(mixId)) {
            return Optional.empty();
        }
        // Cached catalogs may still request a variant that has since been removed.
        for (Mix mix = mixes.get(mixId); mix != null && artwork.hasVariants(mix.name()); mix = mixes.get(mix.parentId())) {
            var variant = artwork.png(mix.name(), filename, large);
            if (variant.isPresent()) {
                return variant;
            }
        }
        return artwork.png(null, filename, large);
    }
}
