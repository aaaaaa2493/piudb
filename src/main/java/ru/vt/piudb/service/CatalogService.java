package ru.vt.piudb.service;

import org.springframework.stereotype.Service;
import ru.vt.piudb.dto.Catalog;
import ru.vt.piudb.repository.ArtworkRepository;
import ru.vt.piudb.repository.PumpOutRepository;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.attribute.FileTime;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.SQLException;
import java.util.HexFormat;
import java.util.List;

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

    public boolean hasSong(int id) {
        return source.songs().stream().anyMatch(song -> song.id() == id);
    }

    public boolean hasPatch(int id) {
        return source.versions().stream().anyMatch(version -> version.id() == id);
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
        var covers = new ArtworkCatalog(source, artwork);
        List<Catalog.Song> songs = source.songs().stream()
                .map(song -> song.withCards(covers.cards(song)))
                .toList();
        return new Catalog(source.mixes(), source.versions(), source.modes(), songs);
    }

    public record Snapshot(byte[] json, String etag) {}
}
