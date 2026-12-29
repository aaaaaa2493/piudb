package ru.vt.piudb.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

public record Catalog(List<Mix> mixes, List<Version> versions, List<Mode> modes, List<Song> songs) {
    public record Mix(int id, String name, Integer parentId) {}

    public record Version(int id, int mixId, String name, Integer parentId) {}

    public record Mode(String code, String name) {}

    public record Song(int id, String title, String cut, List<Credit> artists,
                       List<Change> history, List<Title> titles, List<Bpm> bpms,
                       List<Category> categories, List<Card> cards, List<Visual> visuals, List<Tag> identifiers,
                       List<Tag> labels, List<Chart> charts) {
        public Song withCards(List<Card> cards) {
            return new Song(id, title, cut, artists, history, titles, bpms, categories, cards, visuals, identifiers, labels, charts);
        }
    }

    public record Chart(int id, List<Credit> stepmakers, List<Change> history,
                        List<Rating> ratings, List<Tag> labels) {}

    public record Credit(String name, String prefix) {}

    public record Change(int versionId, String operation,
                         @JsonInclude(JsonInclude.Include.NON_EMPTY) String description) {}

    public record Title(int versionId, String language, String text) {}

    public record Bpm(int versionId, double min, double max) {}

    public record Category(int versionId, String name) {}

    public record Card(String file, List<Change> history, boolean hasLarge,
                       @JsonInclude(JsonInclude.Include.NON_NULL) Integer mixId,
                       @JsonInclude(JsonInclude.Include.NON_NULL) String series, Avif avif) {
        public Card(String file, List<Change> history) {
            this(file, history, false, null, null, null);
        }
    }

    public record Avif(boolean thumbnail, boolean large) {}

    public record Visual(int id, List<VisualCredit> credits, List<Change> history) {}

    public record VisualCredit(int lineOrder, String name, String prefix) {}

    public record Tag(int versionId, String name, String operation) {}

    public record Rating(int versionId, String mode, Integer level) {}
}
