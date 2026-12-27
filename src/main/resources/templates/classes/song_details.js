"use strict";

// Project only this song across releases. Each branch has its own availability and ratings.
class SongDetails {
    constructor(catalog, source) {
        this.catalog = catalog;
        this.source = source;
        this.mixes = new Map(catalog.mixes.map(mix => [mix.id, mix]));
        this.modes = new Map(catalog.modes.map(mode => [mode.code, mode.name]));
        this.releases = new Map();
        this.available = [];
        for (const version of catalog.versions) {
            const patch = catalog.patch(version.id);
            const introduced = patch.introduced(source.history);
            const release = {version, patch, introduced, mix: this.mixes.get(version.mixId)};
            this.releases.set(version.id, release);
            if (introduced !== null) this.available.push(release);
        }
    }

    select(version) {
        this.current = this.releases.get(version.id);
        const {patch, introduced} = this.current;
        this.song = introduced === null ? null : new Song(this.source, patch, introduced);
        this.titles = Array.from(patch.latestBy(this.source.titles, 'language').values());
        this.identifiers = patch.tags(this.source.identifiers);
        this.appearance = patch.latest(this.source.history);
        this.charts = this.chartRows();
    }

    chartRows() {
        const active = this.song?.charts ?? [];
        const records = new Map(this.source.charts.map(chart => [chart.id, chart]));
        const rows = active.map(chart => this.chartRow(records.get(chart.id), chart, this.current));
        for (const chart of active) records.delete(chart.id);

        // Keep removed charts and separate branches discoverable in the all-versions view.
        for (const record of records.values()) {
            const release = this.available.find(({patch}) => patch.introduced(record.history) !== null);
            // Some records have ratings but no appearance history. Keep them out of patch results.
            const patch = release?.patch ?? Array.from(this.releases.values())
                .find(item => record.ratings.some(rating => rating.versionId === item.version.id))?.patch ?? this.current.patch;
            const chart = new Chart(record, patch, release ? patch.introduced(record.history) : null);
            rows.push(this.chartRow(record, chart, release));
        }
        return rows;
    }

    chartRow(record, chart, release) {
        const ratings = release ? release.patch.onBranch(record.ratings) : [];
        const previous = ratings.find(rating => rating.mode !== chart.mode || rating.level !== chart.level);
        return {record, chart, previous, release, active: release === this.current};
    }

    versionsByMix() {
        const mixes = new Map();
        for (const release of this.available) {
            if (!mixes.has(release.mix)) mixes.set(release.mix, []);
            mixes.get(release.mix).push(release);
        }
        return mixes;
    }

    history(chart = null) {
        const groups = new Map();
        const add = (type, rows, card) => {
            for (const row of rows) {
                if (!groups.has(row.versionId)) groups.set(row.versionId, []);
                groups.get(row.versionId).push({type, row, card});
            }
        };
        const item = chart ?? this.source;
        add('Appearance', item.history);
        if (chart) {
            add('Rating', chart.ratings);
        } else {
            add('Title', item.titles);
            add('BPM', item.bpms);
            add('Category', item.categories);
            add('Game ID', item.identifiers);
            for (const card of item.cards) add('Artwork', card.history, card);
        }
        add('Label', item.labels);

        const history = [];
        for (const [id, release] of this.releases) {
            if (groups.has(id)) history.push({release, events: groups.get(id)});
        }
        return history;
    }
}
