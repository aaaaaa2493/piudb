package ru.vt.piudb.service;

import ru.vt.piudb.dto.Catalog;
import ru.vt.piudb.dto.Catalog.Avif;
import ru.vt.piudb.dto.Catalog.Card;
import ru.vt.piudb.dto.Catalog.Change;
import ru.vt.piudb.dto.Catalog.Song;
import ru.vt.piudb.dto.Catalog.Version;
import ru.vt.piudb.repository.ArtworkRepository;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Builds the card records for one catalog snapshot, leaving the SQLite records untouched. */
final class ArtworkCatalog {
    private record Image(Integer mixId, String series, Avif avif) {}
    private record Variant(int versionId, Image image) {}
    private record State(boolean songAvailable, Image variant, Image assigned) {}

    private final List<Version> versions;
    private final Map<String, Avif> originals;
    private final Map<String, List<Variant>> variants = new HashMap<>();

    ArtworkCatalog(Catalog source, ArtworkRepository artwork) throws IOException {
        originals = artwork.coverFiles("");
        // The catalog is newest first. Process parents before their descendants.
        versions = source.versions().reversed();
        Map<Integer, Version> byId = new HashMap<>();
        Map<Integer, String> mixes = new HashMap<>();
        source.mixes().forEach(mix -> mixes.put(mix.id(), mix.name()));
        for (var version : versions) {
            byId.put(version.id(), version);
            var mix = mixes.get(version.mixId());
            if (!artwork.hasVariants(mix)) continue;

            var parent = byId.get(version.parentId());
            boolean firstInMix = parent == null || parent.mixId() != version.mixId();
            if (firstInMix) {
                addVariants(version, null, artwork.coverFiles(mix));
            }
            // A series overrides the mix-wide image when both start in this patch.
            var series = seriesOf(version);
            if (series != null && (firstInMix || !series.equals(seriesOf(parent)))) {
                addVariants(version, series, artwork.coverFiles(mix + "/" + series));
            }
        }
    }

    private static String seriesOf(Version version) {
        var name = version.name();
        int dot = name.indexOf('.');
        return name.startsWith("v") && dot > 1 ? name.substring(1, dot) + ".x" : null;
    }

    private void addVariants(Version version, String series, Map<String, Avif> files) {
        files.forEach((file, avif) -> variants.computeIfAbsent(file, _ -> new ArrayList<>())
                .add(new Variant(version.id(), new Image(version.mixId(), series, avif))));
    }

    List<Card> cards(Song song) {
        List<Card> result = new ArrayList<>();
        for (var card : song.cards()) {
            var file = card.file();
            var original = originals.get(file);
            List<Variant> covers = variants.getOrDefault(file, List.of());
            if (covers.isEmpty()) {
                result.add(new Card(file, card.history(), original != null, null, null, original));
                continue;
            }

            // Keep every physical image in the gallery, even if it has no history.
            Map<Image, List<Change>> histories = new LinkedHashMap<>();
            Map<Integer, Image> replacements = new HashMap<>();
            var fallback = new Image(null, null, original);
            if (original == null) {
                List<Image> common = covers.stream().map(Variant::image).filter(i -> i.series() == null).distinct().toList();
                if (common.size() == 1) fallback = common.getFirst();
            }
            histories.put(fallback, new ArrayList<>());
            for (var cover : covers) {
                histories.computeIfAbsent(cover.image(), _ -> new ArrayList<>());
                replacements.put(cover.versionId(), cover.image());
            }
            buildHistory(song, card, fallback, replacements, histories);
            histories.forEach((image, history) -> {
                if (image.avif() != null || !history.isEmpty()) {
                    result.add(new Card(file, history, image.avif() != null, image.mixId(), image.series(), image.avif()));
                }
            });
        }
        return result;
    }

    private void buildHistory(Song song, Card card, Image fallback, Map<Integer, Image> replacements,
                              Map<Image, List<Change>> histories) {
        Map<Integer, Change> assignments = new HashMap<>();
        card.history().forEach(change -> assignments.put(change.versionId(), change));
        Map<Integer, Boolean> availability = new HashMap<>();
        song.history().forEach(change -> availability.put(change.versionId(), !change.operation().equals("DELETE")));

        Map<Integer, State> states = new HashMap<>();
        var initial = new State(false, fallback, null);
        for (var version : versions) {
            int id = version.id();
            var parent = states.getOrDefault(version.parentId(), initial);
            boolean available = availability.getOrDefault(id, parent.songAvailable());
            var variant = replacements.getOrDefault(id, parent.variant());
            var assigned = parent.assigned();
            var change = assignments.get(id);
            if (change != null && change.operation().equals("DELETE")) {
                histories.get(assigned != null ? assigned : variant).add(change);
                assigned = null;
            } else {
                // While a song is absent, defer a folder change until it returns.
                boolean replaced = assigned != null && !assigned.equals(variant) && (available || change != null);
                if (replaced) histories.get(assigned).add(new Change(id, "DELETE", null));
                if (change != null || replaced) {
                    histories.get(variant).add(change != null ? change : new Change(id, "INSERT", null));
                    assigned = variant;
                }
            }
            states.put(id, new State(available, variant, assigned));
        }
    }
}
