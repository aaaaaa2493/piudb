package ru.vt.piudb.service;

import org.springframework.stereotype.Service;
import ru.vt.piudb.dto.Catalog;
import ru.vt.piudb.dto.Catalog.Card;
import ru.vt.piudb.dto.Catalog.Cover;
import ru.vt.piudb.repository.ArtworkRepository;
import ru.vt.piudb.repository.PumpOutRepository;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.attribute.FileTime;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class CatalogService {
    private final Catalog source;
    private final ArtworkRepository artwork;
    private final ObjectMapper mapper;
    private final MessageDigest digest;
    private List<FileTime> directoryTimes;
    private Snapshot snapshot;

    public CatalogService(PumpOutRepository repository, ArtworkRepository artwork, ObjectMapper mapper)
            throws SQLException, NoSuchAlgorithmException, IOException {
        this.source = repository.read();
        this.artwork = artwork;
        this.mapper = mapper;
        digest = MessageDigest.getInstance("SHA-256");
        snapshot();
    }

    public List<Catalog.Mix> mixes() {
        return source.mixes();
    }

    public synchronized Snapshot snapshot() throws IOException {
        var times = artwork.coverDirectoryTimes();
        if (!times.equals(directoryTimes)) {
            byte[] json = mapper.writeValueAsBytes(withCovers());
            String etag = "W/\"" + HexFormat.of().formatHex(digest.digest(json)) + "\"";
            snapshot = new Snapshot(json, etag);
            directoryTimes = times;
        }
        return snapshot;
    }

    private Catalog withCovers() throws IOException {
        Set<String> large = artwork.coverFiles();
        Map<String, List<Cover>> variants = new HashMap<>();
        Map<Integer, Integer> versionMixes = new HashMap<>();
        source.versions().forEach(version -> versionMixes.put(version.id(), version.mixId()));

        for (var mix : source.mixes()) {
            if (!artwork.hasVariants(mix.name())) {
                continue;
            }
            Set<String> files = artwork.variantFiles(mix.name());
            // A mix-wide cover starts at the first patch of each branch in this mix.
            for (var version : source.versions()) {
                if (version.mixId() != mix.id() || Integer.valueOf(mix.id()).equals(versionMixes.get(version.parentId()))) {
                    continue;
                }
                var cover = new Cover(version.id(), mix.id());
                for (String file : files) {
                    variants.computeIfAbsent(file, _ -> new ArrayList<>()).add(cover);
                }
            }
        }

        List<Catalog.Song> songs = source.songs().stream()
                .map(song -> song.withCards(song.cards().stream()
                        .map(card -> new Card(card.file(), card.history(), large.contains(card.file()),
                                variants.getOrDefault(card.file(), List.of())))
                        .toList()))
                .toList();
        return new Catalog(source.mixes(), source.versions(), source.modes(), songs);
    }

    public record Snapshot(byte[] json, String etag) {}
}
