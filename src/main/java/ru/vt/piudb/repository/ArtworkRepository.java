package ru.vt.piudb.repository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Repository;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

@Repository
public class ArtworkRepository {
    private static final Pattern PNG = Pattern.compile("[a-zA-Z0-9_-]+\\.png");
    private static final List<String> WIDESCREEN_MIXES = List.of("XX", "Phoenix", "Phoenix 2");

    private final Path cards;
    private final Path bigCards;
    private final List<Path> coverDirectories;

    public ArtworkRepository(@Value("${piudb.artwork}") String artwork) {
        var root = Path.of(artwork).toAbsolutePath().normalize();
        cards = root.resolve("card");
        bigCards = root.resolve("card_big");
        coverDirectories = new ArrayList<>();
        coverDirectories.add(bigCards);
        WIDESCREEN_MIXES.forEach(name -> coverDirectories.add(bigCards.resolve(name)));
    }

    public boolean hasVariants(String mix) {
        return WIDESCREEN_MIXES.contains(mix);
    }

    public Optional<Path> thumbnail(String filename) throws IOException {
        return find(cards, filename);
    }

    public Optional<Path> cover(String filename) throws IOException {
        return find(bigCards, filename);
    }

    public Optional<Path> variant(String mix, String filename) throws IOException {
        return hasVariants(mix) ? find(bigCards.resolve(mix), filename) : Optional.empty();
    }

    private Optional<Path> find(Path directory, String filename) throws IOException {
        if (!PNG.matcher(filename).matches()) {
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

    public Set<String> coverFiles() throws IOException {
        return files(bigCards);
    }

    public Set<String> variantFiles(String mix) throws IOException {
        return hasVariants(mix) ? files(bigCards.resolve(mix)) : Set.of();
    }

    private Set<String> files(Path directory) throws IOException {
        if (!Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS) || !directory.toRealPath().equals(directory)) {
            return Set.of();
        }
        Set<String> names = new HashSet<>();
        try (var entries = Files.list(directory)) {
            entries.filter(file -> Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) && Files.isReadable(file))
                    .map(file -> file.getFileName().toString())
                    .filter(name -> PNG.matcher(name).matches())
                    .forEach(names::add);
        }
        return names;
    }
}
