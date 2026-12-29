package ru.vt.piudb.repository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Repository;
import ru.vt.piudb.dto.Catalog.Avif;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

@Repository
public class ArtworkRepository {
    private static final Pattern PNG = Pattern.compile("[a-zA-Z0-9_-]+\\.png");
    private static final Pattern AVIF = Pattern.compile("[a-zA-Z0-9_-]+\\.avif");
    private static final List<String> WIDESCREEN_MIXES = List.of("XX", "Phoenix", "Phoenix 2");

    private final Path cards;
    private final Path bigCards;
    private final Path avifCards;
    private final Path avifBigCards;
    private final List<Path> coverDirectories;

    public ArtworkRepository(@Value("${piudb.artwork}") String artwork) {
        var root = Path.of(artwork).toAbsolutePath().normalize();
        cards = root.resolve("card");
        bigCards = root.resolve("card_big");
        avifCards = root.resolve("avif_card");
        avifBigCards = root.resolve("avif_card_big");
        coverDirectories = new ArrayList<>();
        for (var directory : List.of(bigCards, avifCards, avifBigCards)) {
            coverDirectories.add(directory);
            WIDESCREEN_MIXES.forEach(name -> coverDirectories.add(directory.resolve(name)));
        }
    }

    public boolean hasVariants(String mix) {
        return WIDESCREEN_MIXES.contains(mix);
    }

    public Optional<Path> png(String mix, String filename, boolean large) throws IOException {
        if (mix != null && !hasVariants(mix)) {
            return Optional.empty();
        }
        var folder = mix == null ? "" : mix;
        var original = find(bigCards.resolve(folder), filename, PNG);
        if (large || original.isEmpty()) {
            return original;
        }
        var thumbnail = find(cards.resolve(folder), filename, PNG);
        return thumbnail.isPresent() ? thumbnail : original;
    }

    public Optional<Path> avif(String mix, String filename, boolean large) throws IOException {
        var directory = large ? avifBigCards : avifCards;
        if (mix != null) {
            if (!hasVariants(mix)) {
                return Optional.empty();
            }
            directory = directory.resolve(mix);
        }
        return find(directory, filename, AVIF);
    }

    private Optional<Path> find(Path directory, String filename, Pattern pattern) throws IOException {
        if (!pattern.matcher(filename).matches()) {
            return Optional.empty();
        }
        var file = directory.resolve(filename);
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) || !Files.isReadable(file)) {
            return Optional.empty();
        }
        // Reject linked directories and case mismatches on case-insensitive filesystems.
        var actual = file.toRealPath();
        return actual.equals(file) && actual.getFileName().toString().equals(filename)
                ? Optional.of(actual) : Optional.empty();
    }

    public List<FileTime> coverDirectoryTimes() throws IOException {
        List<FileTime> times = new ArrayList<>();
        for (Path directory : coverDirectories) {
            times.add(Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)
                    ? Files.getLastModifiedTime(directory) : FileTime.fromMillis(0));
        }
        return times;
    }

    public Map<String, Avif> coverFiles(String mix) throws IOException {
        if (mix != null && !hasVariants(mix)) {
            return Map.of();
        }
        var folder = mix == null ? "" : mix;
        Set<String> thumbnails = files(avifCards.resolve(folder), AVIF);
        Set<String> large = files(avifBigCards.resolve(folder), AVIF);
        Map<String, Avif> covers = new HashMap<>();
        // PNGs define the artwork history. Generated copies belong to that exact variant.
        for (var png : files(bigCards.resolve(folder), PNG)) {
            var avif = png.substring(0, png.lastIndexOf('.')) + ".avif";
            covers.put(png, new Avif(thumbnails.contains(avif), large.contains(avif)));
        }
        return covers;
    }

    private Set<String> files(Path directory, Pattern pattern) throws IOException {
        if (!Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS) || !directory.toRealPath().equals(directory)) {
            return Set.of();
        }
        Set<String> names = new HashSet<>();
        try (var entries = Files.list(directory)) {
            entries.filter(file -> Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) && Files.isReadable(file))
                    .map(file -> file.getFileName().toString())
                    .filter(name -> pattern.matcher(name).matches())
                    .forEach(names::add);
        }
        return names;
    }
}
