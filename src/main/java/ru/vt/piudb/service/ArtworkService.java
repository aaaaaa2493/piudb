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

    public Optional<Path> thumbnail(String filename) throws IOException {
        return artwork.thumbnail(filename);
    }

    public Optional<Path> cover(Integer mixId, String filename) throws IOException {
        if (mixId != null && !mixes.containsKey(mixId)) {
            return Optional.empty();
        }
        // Cached catalogs may still request a variant that has since been removed.
        for (Mix mix = mixes.get(mixId); mix != null && artwork.hasVariants(mix.name()); mix = mixes.get(mix.parentId())) {
            var variant = artwork.variant(mix.name(), filename);
            if (variant.isPresent()) {
                return variant;
            }
        }
        var cover = artwork.cover(filename);
        return cover.isPresent() ? cover : thumbnail(filename);
    }
}
