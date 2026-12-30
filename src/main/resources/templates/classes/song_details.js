"use strict";

// Project only this song across releases. Each branch has its own availability and ratings.
class SongDetails {
    constructor(catalog, source) {
        this.catalog = catalog;
        this.source = source;
        this.mixes = catalog.mixById;
        this.modes = catalog.modeNames;
        this.releases = catalog.releases;
        this.available = [];
        for (const release of this.releases.values()) {
            if (release.patch.introduced(source.history) !== null) this.available.push(release);
        }
    }

    select(version) {
        this.current = this.releases.get(version.id);
        this.lastSeen = this.available.find(({patch}) => patch.rootId === this.current.patch.rootId) ?? this.available[0];
        // Keep the last available artwork and song info without carrying charts into this patch.
        const {patch} = this.isAvailable ? this.current : this.lastSeen ?? this.current;
        this.song = new Song(this.source, patch, patch.introduced(this.source.history));
        this.activeCharts = this.isAvailable ? this.song.charts : [];
        this.titles = Array.from(patch.latestBy(this.source.titles, 'language').values());
        this.identifiers = patch.tags(this.source.identifiers);
        this.appearance = this.current.patch.latest(this.source.history);
        this.charts = this.chartRows();
    }

    get isAvailable() {
        return this.available.includes(this.current);
    }

    get until() {
        if (!this.lastSeen) return null;
        // Earlier removals do not count if the song returned later on this branch.
        const removed = this.source.history.some(change => change.operation === 'DELETE'
            && this.releases.get(change.versionId).version.parentId === this.lastSeen.version.id);
        return removed ? this.lastSeen.mix : null;
    }

    chartRows() {
        const records = new Map(this.source.charts.map(chart => [chart.id, chart]));
        const rows = this.activeCharts.map(chart => this.chartRow(records.get(chart.id), chart, this.current));
        for (const chart of this.activeCharts) records.delete(chart.id);

        // Show each other chart at its last known rating, including separate branches.
        const other = [];
        for (const record of records.values()) {
            const release = this.chartLastSeen(record);
            // Some records have ratings but no appearance history. Keep them out of patch results.
            const patch = release?.patch ?? Array.from(this.releases.values())
                .find(item => record.ratings.some(rating => rating.versionId === item.version.id))?.patch ?? this.current.patch;
            const chart = new Chart(record, patch, release ? patch.introduced(record.history) : null);
            other.push(this.chartRow(record, chart, release));
        }
        return rows.concat(this.current.patch.sortCharts(other, row => row.chart));
    }

    chartLastSeen(record, rootId) {
        return this.available.find(({patch}) => (rootId == null || patch.rootId === rootId)
            && patch.introduced(record.history) !== null);
    }

    chartRow(record, chart, release) {
        const ratings = release ? release.patch.onBranch(record.ratings) : [];
        const previous = ratings.find(rating => rating.mode !== chart.mode || rating.level !== chart.level);
        const active = release === this.current;
        const lastSeen = active ? this.chartLastSeen(record, release.patch.rootId) : release;
        return {record, chart, previous, active, lastSeen};
    }

    versionsByMix() {
        const mixes = new Map();
        for (const release of this.available) {
            if (!mixes.has(release.mix)) mixes.set(release.mix, []);
            mixes.get(release.mix).push(release);
        }
        return mixes;
    }

    branch(release) {
        const root = this.releases.get(release.patch.rootId).mix.name;
        if (root === 'PRO') return 'infinity';
        if (root === 'Prime JE') return 'prime-je';
        return 'main';
    }

    availability(change, chart) {
        const {versionId, operation} = change;
        const withSong = !!chart && this.source.history.some(row =>
            row.versionId === versionId && row.operation === operation);
        const songRemains = !!chart && operation === 'DELETE' && this.available.includes(this.releases.get(versionId));
        const gap = operation === 'REVIVE' ? this.returnGap(versionId, chart) : null;
        return {...change, isChart: !!chart, withSong, songRemains, gap};
    }

    returnGap(versionId, chart) {
        // Only count whole mixes on this release's branch, excluding both endpoints.
        const current = this.releases.get(versionId);
        const skipped = new Set();
        let previous = this.releases.get(current.version.parentId);
        while (previous) {
            if (this.available.includes(previous) && (!chart || previous.patch.introduced(chart.history) != null)) {
                skipped.delete(previous.mix);
                return {lastSeen: previous, mixes: skipped.size};
            }
            if (previous.mix !== current.mix) skipped.add(previous.mix);
            previous = this.releases.get(previous.version.parentId);
        }
        return null;
    }

    previousValue(row, rows, key) {
        const {parentId} = this.releases.get(row.versionId).version;
        const parent = this.releases.get(parentId)?.patch;
        return key ? parent?.latestBy(rows, key).get(row[key]) : parent?.latest(rows);
    }

    fieldChanges(rows, key) {
        return rows.map(row => {
            const previous = this.previousValue(row, rows, key);
            return previous ? {...row, previous} : row;
        });
    }

    ratingChange(rating, ratings) {
        const previous = this.previousValue(rating, ratings);
        if (!previous || (previous.mode === rating.mode && previous.level === rating.level)) return rating;
        return {...rating, previous};
    }

    static byVersion(changes) {
        const versions = new Map();
        for (const row of changes) {
            if (!versions.has(row.versionId)) versions.set(row.versionId, []);
            versions.get(row.versionId).push(row);
        }
        return [...versions.values()];
    }

    identifierChanges() {
        return SongDetails.byVersion(this.source.identifiers).flatMap(rows => {
            if (rows.length !== 2) return rows;
            const previous = rows.find(row => row.operation === 'DELETE');
            const current = rows.find(row => row.operation !== 'DELETE');
            return previous && current ? [{...current, previous}] : rows;
        });
    }

    artworkChanges() {
        const changes = this.source.cards.flatMap(card => card.history.map(row => ({...row, card})));
        return SongDetails.byVersion(changes).flatMap(rows => {
            const removed = rows.filter(row => row.operation === 'DELETE');
            const current = rows.filter(row => row.operation !== 'DELETE');
            const added = current.filter(row => row.operation === 'INSERT');
            for (const row of added) {
                // With multiple changes, only a matching filename identifies the replacement.
                const index = removed.length === 1 && added.length === 1 ? 0
                    : removed.findIndex(old => old.card.file === row.card.file);
                if (index !== -1) row.previous = removed.splice(index, 1)[0];
            }
            return removed.concat(current);
        });
    }

    chartChanges() {
        const groups = new Map(['INSERT', 'CROSS', 'REVIVE', 'DELETE'].map(operation => [operation, new Map()]));
        const rerates = new Map();
        const add = (versions, versionId, row) => {
            if (!versions.has(versionId)) versions.set(versionId, []);
            versions.get(versionId).push(row);
        };
        for (const chart of this.source.charts) {
            for (const {versionId, operation} of chart.history) {
                const versions = groups.get(operation);
                if (versions) add(versions, versionId, chart);
            }
            for (const rating of chart.ratings) {
                const change = this.ratingChange(rating, chart.ratings);
                if (change.previous) add(rerates, rating.versionId, {id: chart.id, ...change});
            }
        }

        const changes = [];
        for (const [operation, versions] of groups) {
            for (const [versionId, records] of versions) {
                // Show removed charts at their last playable rating on this branch.
                const current = this.releases.get(versionId);
                const release = operation === 'DELETE' ? this.releases.get(current.version.parentId) : current;
                if (!this.available.includes(release)) continue;
                const charts = release.patch.charts(records);
                if (charts.length) changes.push({versionId, operation, release, charts});
            }
        }
        // A rating can change even in the patch that removes the chart.
        for (const [versionId, ratings] of rerates) {
            const release = this.releases.get(versionId);
            changes.push({versionId, operation: 'RERATE', release, charts: release.patch.sortCharts(ratings)});
        }
        return changes;
    }

    visualChange(visual, change) {
        const {versionId, operation} = change;
        const lines = Catalog.visualLines(visual.credits);
        if (!lines.length) {
            // A removal inherits the background label from the previous patch on this branch.
            const {parentId} = this.releases.get(versionId).version;
            const assignment = operation === 'DELETE' ? this.releases.get(parentId)?.patch.latest(visual.history) : change;
            if (assignment?.description) lines.push(assignment.description);
        }
        return {versionId, operation, lines};
    }

    songEvents(add) {
        const item = this.source;
        add('Appearance', item.history.map(row => this.availability(row)));
        add('Title', this.fieldChanges(item.titles, 'language'));
        add('BPM', this.fieldChanges(item.bpms));
        add('Category', this.fieldChanges(item.categories));
        add('Game ID', this.identifierChanges());
        add('Artwork', this.artworkChanges());
        // Within one patch, show the retired revision before its replacement.
        const removedFirst = (a, b) => Number(b.operation === 'DELETE') - Number(a.operation === 'DELETE');
        const visuals = (item.visuals ?? []).flatMap(visual => visual.history.map(row => this.visualChange(visual, row)));
        add('Visuals', visuals.sort(removedFirst));
        add('Label', item.labels);
    }

    history(chart = null) {
        const groups = new Map();
        const add = (type, rows) => {
            for (const row of rows) {
                if (!groups.has(row.versionId)) groups.set(row.versionId, []);
                groups.get(row.versionId).push({type, row});
            }
        };
        if (chart) {
            add('Appearance', chart.history.map(row => this.availability(row, chart)));
            add('Rating', chart.ratings.map(row => this.ratingChange(row, chart.ratings)));
            add('Label', chart.labels);
        } else {
            this.songEvents(add);
            add('Charts', this.chartChanges());
        }

        const history = [];
        for (const [id, release] of this.releases) {
            if (groups.has(id)) history.push({release, events: groups.get(id)});
        }
        return history;
    }
}
