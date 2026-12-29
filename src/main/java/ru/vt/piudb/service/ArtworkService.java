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

    public Optional<Path> avif(Integer mixId, String series, String filename, boolean large) throws IOException {
        var mix = mixes.get(mixId);
        if (mixId != null && mix == null) {
            return Optional.empty();
        }
        var folder = mix == null ? "" : mix.name();
        return artwork.avif(series == null ? folder : folder + "/" + series, filename, large);
    }

    public Optional<Path> png(Integer mixId, String series, String filename, boolean large) throws IOException {
        if (mixId != null && !mixes.containsKey(mixId)) {
            return Optional.empty();
        }
        if (series != null) {
            return artwork.png(mixes.get(mixId).name() + "/" + series, filename, large);
        }
        // Cached catalogs may still request a variant that has since been removed.
        for (Mix mix = mixes.get(mixId); mix != null && artwork.hasVariants(mix.name()); mix = mixes.get(mix.parentId())) {
            var variant = artwork.png(mix.name(), filename, large);
            if (variant.isPresent()) {
                return variant;
            }
        }
        return artwork.png("", filename, large);
    }
}
