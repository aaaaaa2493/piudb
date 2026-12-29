"use strict";

class CatalogSearch {
    static collator = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});
    static rank = {exactTitle: 0, titleStart: 1, title: 2, artist: 3, chart: 4};

    constructor(songs, version, versions) {
        this.songs = songs;
        this.version = version;
        this.order = new Map(versions.map((patch, index) => [patch.id, index]));
        this.entries = songs.map(song => ({
            song,
            titles: [...new Set([song.title, ...song.titles].map(CatalogSearch.normalize))],
            artist: CatalogSearch.normalize(song.artist),
            identifier: CatalogSearch.normalize(song.identifier),
            charts: song.charts.map(chart => ({
                chart,
                fields: CatalogSearch.chartFields(chart),
            })),
        }));
    }

    static allVersions(catalog, version) {
        // Use the same current and last-seen ratings as the two tables on the song page.
        const songs = catalog.songs.map(source => {
            const details = new SongDetails(catalog, source);
            details.select(version);
            return {
                ...details.song,
                other: !details.isAvailable,
                lastSeen: details.lastSeen,
                titles: source.titles.map(title => title.text),
                charts: details.charts.map(({chart, active}) => active ? chart : {...chart, other: true}),
            };
        });
        return new CatalogSearch(songs, version, catalog.versions);
    }

    static chartFields(chart) {
        const mode = Fmt.mode(chart.mode);
        const level = Fmt.level(chart.level);
        const modes = mode === chart.mode ? [mode] : [mode, chart.mode];
        const ratings = modes.flatMap(code => level.length === 1
            ? [`${code}${level}`, `${code}0${level}`] : [`${code}${level}`]);
        return [chart.stepmaker, ...ratings].map(this.normalize);
    }

    static normalize(text) {
        return text.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim();
    }

    static wordMatchers(query) {
        const counts = new Map();
        for (const word of query.split(' ')) {
            if (word) counts.set(word, (counts.get(word) ?? 0) + 1);
        }
        // Repeated words need distinct occurrences in one field, not copies of a title or rating.
        return Array.from(counts, ([word, count]) => count === 1
            ? text => text.includes(word)
            : text => text.split(word, count + 1).length > count);
    }

    static relevance(titles, query, words, chartWords) {
        if (!query) return null;
        if (titles.includes(query)) return this.rank.exactTitle;
        let rank = chartWords.length ? this.rank.chart : this.rank.artist;
        for (const title of titles) {
            if (title.startsWith(query)) return this.rank.titleStart;
            if (words.every(test => test(title))) rank = this.rank.title;
        }
        return rank;
    }

    find(filters, section, sort) {
        const query = CatalogSearch.normalize(filters.query);
        const words = CatalogSearch.wordMatchers(query);
        const matches = [];
        const needsChart = section === 'charts' || filters.modes.size || filters.levels.size
            || filters.stepmaker || filters.newCharts;
        if (filters.minBpm != null && filters.maxBpm != null && filters.minBpm > filters.maxBpm) return matches;
        for (const {song, titles, artist, identifier, charts} of this.entries) {
            if (filters.categories.size && !filters.categories.has(song.category)) continue;
            if (filters.cuts.size && !filters.cuts.has(song.cut)) continue;
            if (filters.minBpm != null && (!song.bpmMax || song.bpmMax < filters.minBpm)) continue;
            if (filters.maxBpm != null && (!song.bpmMin || song.bpmMin > filters.maxBpm)) continue;

            const chartWords = words.filter(test => !titles.some(test) && !test(artist) && !test(identifier));
            const songLabel = !filters.label || song.labels.includes(filters.label);
            const relevance = CatalogSearch.relevance(titles, query, words, chartWords);
            if (!needsChart && songLabel && !chartWords.length) {
                matches.push(this.songMatch(song, relevance));
                continue;
            }
            const selected = [];
            // All chart predicates have to match the same chart, even in the grouped song view.
            for (const entry of charts) {
                const chart = entry.chart;
                if (filters.modes.size && !filters.modes.has(chart.mode)) continue;
                if (filters.levels.size && !filters.levels.has(Fmt.level(chart.level))) continue;
                if (filters.stepmaker && !chart.stepmakers.includes(filters.stepmaker)) continue;
                if (!songLabel && !chart.labels.includes(filters.label)) continue;
                if (filters.newCharts && chart.introduced !== this.version.id) continue;
                if (!chartWords.every(test => entry.fields.some(test))) continue;

                if (section === 'charts') matches.push({song, chart, charts: [chart], other: !!chart.other, relevance});
                else selected.push(chart);
            }
            if (selected.length) matches.push(this.songMatch(song, relevance, selected));
        }
        return this.sort(matches, sort);
    }

    songMatch(song, relevance, selected) {
        // Keep one card per song, even when both groups contain matching charts.
        const charts = selected ?? song.charts;
        const current = charts.filter(chart => !chart.other);
        const other = selected ? !current.length : !!song.other;
        return {song, charts: other ? charts : current, other, relevance};
    }

    sort(matches, sort) {
        const compare = CatalogSearch.collator.compare;
        const release = item => this.order.get((item.chart ?? item.song).introduced);
        const newest = (a, b) => release(a) - release(b) || b.song.id - a.song.id;
        const highest = item => Math.max(0, ...item.charts.map(chart => chart.level ?? 0));
        return matches.sort((a, b) => {
            // A song can still be in the patch even if only its older charts matched.
            if (a.song.other !== b.song.other) return a.song.other ? 1 : -1;
            if (a.other !== b.other) return a.other ? 1 : -1;
            switch (sort) {
                case 'relevance': return a.relevance - b.relevance || newest(a, b);
                case 'title': return compare(a.song.title, b.song.title);
                case 'artist': return compare(a.song.artist, b.song.artist) || compare(a.song.title, b.song.title);
                case 'bpm': return b.song.bpmMax - a.song.bpmMax;
                case 'level': return highest(b) - highest(a);
                case 'oldest': return newest(b, a);
                default: return newest(a, b);
            }
        });
    }
}
