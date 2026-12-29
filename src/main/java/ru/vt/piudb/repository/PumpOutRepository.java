package ru.vt.piudb.repository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Repository;
import ru.vt.piudb.dto.Catalog;
import ru.vt.piudb.dto.Catalog.*;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Repository
public class PumpOutRepository {
    private final Path database;

    public PumpOutRepository(@Value("${piudb.database}") String path) {
        database = Path.of(path).toAbsolutePath().normalize();
    }

    public Catalog read() throws SQLException {
        if (!Files.isRegularFile(database) || !Files.isReadable(database)) {
            throw new IllegalStateException("Cannot read PumpOut database: " + database
                    + ". Provide db/pumpout.db or set PIUDB_DATABASE.");
        }
        try (var db = DriverManager.getConnection("jdbc:sqlite:" + database.toUri() + "?mode=ro&immutable=1")) {
            return new Catalog(
                    query(db, "SELECT mixId, internalTitle, parentMixId FROM mix ORDER BY sortOrder DESC",
                            r -> new Mix(r.getInt("mixId"), r.getString("internalTitle"),
                                    (Integer) r.getObject("parentMixId"))),
                    query(db, """
                            SELECT versionId, mixId, internalTitle, parentVersionId
                            FROM version ORDER BY sortOrder DESC
                            """, r -> new Version(r.getInt("versionId"), r.getInt("mixId"),
                            r.getString("internalTitle"), (Integer) r.getObject("parentVersionId"))),
                    query(db, "SELECT internalAbbreviation, internalTitle FROM mode ORDER BY sortOrder",
                            r -> new Mode(r.getString("internalAbbreviation"), r.getString("internalTitle"))),
                    songs(db));
        }
    }

    private List<Song> songs(Connection db) throws SQLException {
        var artists = group(db, """
                SELECT songId, internalTitle, prefix FROM songArtist
                JOIN artist USING (artistId) ORDER BY songId, sortOrder
                """, PumpOutRepository::credit);
        var history = group(db, """
                SELECT songId, versionId, o.internalTitle, v.internalDescription
                FROM songVersion v JOIN operation o USING (operationId)
                """, PumpOutRepository::change);
        var titles = group(db, """
                SELECT v.songId, v.versionId, l.code, t.title
                FROM songTitleVersion v JOIN songTitle t USING (songTitleId)
                JOIN language l ON l.languageId = v.languageId
                """, r -> new Title(r.getInt("versionId"), r.getString("code"), r.getString("title")));
        var bpms = group(db, """
                SELECT v.songId, v.versionId, b.bpmMin, b.bpmMax
                FROM songBpmVersion v JOIN songBpm b USING (songBpmId)
                """, r -> new Bpm(r.getInt("versionId"), r.getDouble("bpmMin"), r.getDouble("bpmMax")));
        var categories = group(db, """
                SELECT v.songId, v.versionId, c.internalTitle
                FROM songCategoryVersion v JOIN songCategory sc USING (songCategoryId)
                JOIN category c USING (categoryId)
                """, r -> new Category(r.getInt("versionId"), r.getString("internalTitle")));
        var cardHistory = group(db, """
                SELECT songCardId, versionId, o.internalTitle, v.internalDescription
                FROM songCardVersion v JOIN operation o USING (operationId)
                """, PumpOutRepository::change);
        var cards = group(db, """
                SELECT songId, songCardId, path FROM songCard ORDER BY sortOrder, songCardId
                """, r -> new Card(Path.of(r.getString("path")).getFileName().toString(),
                cardHistory.forId(r.getInt("songCardId"))));
        var visuals = visuals(db);
        var identifiers = group(db, """
                SELECT songId, versionId, gameIdentifier AS name, o.internalTitle AS operation
                FROM songGameIdentifier JOIN songGameIdentifierVersion USING (songGameIdentifierId)
                JOIN operation o USING (operationId)
                """, PumpOutRepository::tag);
        var labels = group(db, """
                SELECT songId, versionId, l.internalTitle AS name, o.internalTitle AS operation
                FROM songLabel JOIN songLabelVersion USING (songLabelId)
                JOIN label l USING (labelId) JOIN operation o USING (operationId) ORDER BY l.sortOrder
                """, PumpOutRepository::tag);
        var charts = charts(db);
        return query(db, """
                SELECT songId, s.internalTitle, c.internalTitle AS cut
                FROM song s JOIN cut c USING (cutId) ORDER BY songId
                """, r -> {
            int id = r.getInt("songId");
            return new Song(id, r.getString("internalTitle"), r.getString("cut"), artists.forId(id),
                    history.forId(id), titles.forId(id), bpms.forId(id), categories.forId(id),
                    cards.forId(id), visuals.forId(id), identifiers.forId(id), labels.forId(id), charts.forId(id));
        });
    }

    private RowsById<Visual> visuals(Connection db) throws SQLException {
        // Visual prefixes include the exact spacing and punctuation of the credits.
        var credits = group(db, """
                SELECT songVisualId, lineOrder, internalTitle, prefix FROM songVisualArtist
                JOIN artist USING (artistId) ORDER BY songVisualId, lineOrder, sortOrder
                """, r -> new VisualCredit(r.getInt("lineOrder"), r.getString("internalTitle"), r.getString("prefix")));
        var history = group(db, """
                SELECT songVisualId, versionId, o.internalTitle, v.internalDescription
                FROM songVisualVersion v JOIN operation o USING (operationId)
                """, PumpOutRepository::change);
        return group(db, "SELECT songId, songVisualId FROM songVisual ORDER BY songVisualId", r -> {
            int id = r.getInt("songVisualId");
            return new Visual(id, credits.forId(id), history.forId(id));
        });
    }

    private RowsById<Chart> charts(Connection db) throws SQLException {
        var stepmakers = group(db, """
                SELECT chartId, internalTitle, prefix FROM chartStepmaker
                JOIN stepmaker USING (stepmakerId) ORDER BY chartId, sortOrder
                """, PumpOutRepository::credit);
        var history = group(db, """
                SELECT chartId, versionId, o.internalTitle, v.internalDescription
                FROM chartVersion v JOIN operation o USING (operationId)
                """, PumpOutRepository::change);
        var ratings = group(db, """
                SELECT v.chartId, v.versionId, m.internalAbbreviation, d.value
                FROM chartRatingVersion v JOIN chartRating r USING (chartRatingId)
                JOIN mode m USING (modeId) JOIN difficulty d USING (difficultyId)
                """, r -> new Rating(r.getInt("versionId"), r.getString("internalAbbreviation"),
                (Integer) r.getObject("value")));
        var labels = group(db, """
                SELECT chartId, versionId, l.internalTitle AS name, o.internalTitle AS operation
                FROM chartLabel JOIN chartLabelVersion USING (chartLabelId)
                JOIN label l USING (labelId) JOIN operation o USING (operationId) ORDER BY l.sortOrder
                """, PumpOutRepository::tag);
        return group(db, "SELECT songId, chartId FROM chart ORDER BY chartId", r -> {
            int id = r.getInt("chartId");
            return new Chart(id, stepmakers.forId(id), history.forId(id), ratings.forId(id), labels.forId(id));
        });
    }

    private static Credit credit(ResultSet row) throws SQLException {
        return new Credit(row.getString("internalTitle"), row.getString("prefix").strip());
    }

    private static Change change(ResultSet row) throws SQLException {
        return new Change(row.getInt("versionId"), row.getString("internalTitle"), row.getString("internalDescription"));
    }

    private static Tag tag(ResultSet row) throws SQLException {
        return new Tag(row.getInt("versionId"), row.getString("name"), row.getString("operation"));
    }

    @FunctionalInterface
    private interface RowMapper<T> {
        T map(ResultSet row) throws SQLException;
    }

    private static <T> List<T> query(Connection db, String sql, RowMapper<T> mapper) throws SQLException {
        List<T> result = new ArrayList<>();
        try (var statement = db.createStatement(); var rows = statement.executeQuery(sql)) {
            while (rows.next()) {
                result.add(mapper.map(rows));
            }
        }
        return result;
    }

    // Load each relation once, grouped by the parent ID in the first column.
    private static <T> RowsById<T> group(Connection db, String sql, RowMapper<T> mapper) throws SQLException {
        Map<Integer, List<T>> groups = new HashMap<>();
        try (var statement = db.createStatement(); var rows = statement.executeQuery(sql)) {
            while (rows.next()) {
                groups.computeIfAbsent(rows.getInt(1), _ -> new ArrayList<>()).add(mapper.map(rows));
            }
        }
        return new RowsById<>(groups);
    }

    private record RowsById<T>(Map<Integer, List<T>> rows) {
        List<T> forId(int id) {
            return rows.getOrDefault(id, List.of());
        }
    }
}
