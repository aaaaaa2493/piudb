'use strict';

class Catalog {
    constructor(data) {
        this.mixes = data.mixes;
        this.versions = data.versions;
        this.modes = data.modes;
        this.songs = data.songs;
        this.songById = new Map(this.songs.map(song => [song.id, song]));
        this.mixById = new Map(this.mixes.map(mix => [mix.id, mix]));
        this.modeNames = new Map(this.modes.map(mode => [mode.code, mode.name]));

        // All songs share the same patch ancestry and release order.
        const parents = new Map(this.versions.map(v => [v.id, v.parentId]));
        const modeOrder = new Map(this.modes.map((mode, index) => [mode.code, index]));
        this.releases = new Map();
        for (const version of this.versions) {
            const patch = new CatalogPatch(version.id, parents, modeOrder);
            this.releases.set(version.id, {version, patch, mix: this.mixById.get(version.mixId)});
        }
    }

    versionsFor(mixId) {
        return this.versions.filter(version => version.mixId === mixId);
    }

    song(id) {
        return this.songById.get(id);
    }

    patch(versionId) {
        return this.releases.get(versionId).patch;
    }

    songsAt(versionId) {
        return this.patch(versionId).visible(this.songs, Song);
    }

    debutMixName(item) {
        return this.releases.get(item.introduced)?.mix.name;
    }

    isBeforeFiesta(version) {
        // Only ancestors of Fiesta used the classic difficulties on the main branch.
        const fiesta = this.mixes.find(mix => mix.name === 'Fiesta');
        const lastClassic = this.versions.find(item => item.mixId === fiesta?.parentId);
        return !!lastClassic && this.patch(lastClassic.id).distance.has(version.id);
    }

    static credits(people) {
        return people.map(({name, prefix}, index) => {
            if (prefix) return `${index ? ' ' : ''}${prefix} ${name}`;
            return index ? `, ${name}` : name;
        }).join('');
    }

    static visualLines(credits) {
        const lines = [];
        for (const {lineOrder, prefix, name} of credits) {
            lines[lineOrder] = (lines[lineOrder] ?? '') + prefix + name;
        }
        return lines;
    }
}

class CatalogPatch {
    static DIFFICULTY_ORDER = [
        'PRACTICE', 'EASY', 'NORMAL', 'HARD', 'CRAZY',
        'DOUBLE', 'FULL DOUBLE', 'FREESTYLE', 'NIGHTMARE',
    ];

    distance = new Map();

    constructor(versionId, parents, modeOrder) {
        this.modeOrder = modeOrder;
        // Only the selected patch and its ancestors can supply values.
        while (parents.has(versionId) && !this.distance.has(versionId)) {
            this.distance.set(versionId, this.distance.size);
            this.rootId = versionId;
            versionId = parents.get(versionId);
        }
    }

    distanceTo(row) {
        return this.distance.get(row?.versionId) ?? Infinity;
    }

    latest(rows) {
        let latest;
        for (const row of rows) {
            if (this.distanceTo(row) < this.distanceTo(latest)) latest = row;
        }
        return latest;
    }

    onBranch(rows) {
        return rows.filter(row => this.distance.has(row.versionId))
            .sort((a, b) => this.distanceTo(a) - this.distanceTo(b));
    }

    latestBy(rows, key) {
        const latest = new Map();
        for (const row of rows) {
            if (this.distanceTo(row) < this.distanceTo(latest.get(row[key]))) {
                latest.set(row[key], row);
            }
        }
        return latest;
    }

    tags(rows) {
        const latest = this.latestBy(rows, 'name');
        return Array.from(latest.values())
            .filter(tag => tag.operation !== 'DELETE')
            .map(tag => tag.name);
    }

    songArtwork(cards) {
        return cards.find(card => this.introduced(card.history) !== null) ?? cards[0];
    }

    introduced(history) {
        const last = this.latest(history);
        if (!last || last.operation === 'DELETE') return null;

        // A revival keeps the first appearance on this branch.
        let first = last;
        for (const change of history) {
            if (change.operation === 'DELETE' || !this.distance.has(change.versionId)) continue;
            if (this.distanceTo(change) > this.distanceTo(first)) first = change;
        }
        return first.versionId;
    }

    visible(items, Type) {
        const result = [];
        for (const item of items) {
            const introduced = this.introduced(item.history);
            if (introduced !== null) result.push(new Type(item, this, introduced));
        }
        return result;
    }

    charts(records) {
        return this.sortCharts(this.visible(records, Chart));
    }

    sortCharts(charts, getChart = chart => chart) {
        const order = mode => this.modeOrder.get(mode) ?? this.modeOrder.size;
        const difficulty = chart => {
            const rank = CatalogPatch.DIFFICULTY_ORDER.findIndex(label => chart.labels?.includes(label));
            return rank === -1 ? CatalogPatch.DIFFICULTY_ORDER.length : rank;
        };
        const compare = (a, b) => order(a.mode) - order(b.mode)
            || (a.level ?? Infinity) - (b.level ?? Infinity)
            || difficulty(a) - difficulty(b)
            || a.id - b.id;
        return charts.sort((a, b) => compare(getChart(a), getChart(b)));
    }
}

class Song {
    constructor(song, patch, introduced) {
        const titles = patch.latestBy(song.titles, 'language');
        const bpm = patch.latest(song.bpms);
        const visual = song.visuals?.find(item => patch.introduced(item.history) !== null);
        const credits = visual?.credits ?? [];

        this.id = song.id;
        this.title = titles.get('en')?.text ?? song.title;
        this.titles = Array.from(titles.values(), title => title.text);
        this.artist = Catalog.credits(song.artists);
        this.artists = song.artists.map(artist => artist.name);
        this.visualArtists = [...new Set(credits.map(credit => credit.name))];
        this.visualLines = Catalog.visualLines(credits);
        this.cut = song.cut;
        this.category = patch.latest(song.categories)?.name ?? '';
        this.bpmMin = bpm?.min ?? null;
        this.bpmMax = bpm?.max ?? null;
        this.artwork = patch.songArtwork(song.cards);
        this.identifier = patch.tags(song.identifiers)[0] ?? '';
        this.labels = patch.tags(song.labels);
        this.introduced = introduced;
        this.charts = patch.charts(song.charts);
    }
}

class Chart {
    constructor(chart, patch, introduced) {
        const rating = patch.latest(chart.ratings);
        this.id = chart.id;
        this.mode = rating?.mode ?? '?';
        this.level = rating?.level ?? null;
        this.stepmakers = chart.stepmakers.map(stepmaker => stepmaker.name);
        this.stepmaker = Catalog.credits(chart.stepmakers);
        this.labels = patch.tags(chart.labels);
        this.introduced = introduced;
    }
}
