"use strict";

class CatalogSearch {
    static collator = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});

    constructor(songs, version, versions) {
        this.version = version;
        this.order = new Map(versions.map((patch, index) => [patch.id, index]));
        this.entries = songs.map(song => ({
            song,
            text: CatalogSearch.normalize([song.title, ...song.titles, song.artist, song.identifier].join(' ')),
            charts: song.charts.map(chart => ({
                chart,
                text: CatalogSearch.chartText(chart),
            })),
        }));
    }

    static chartText(chart) {
        const mode = Fmt.mode(chart.mode);
        const level = Fmt.level(chart.level);
        const modes = mode === chart.mode ? [mode] : [mode, chart.mode];
        const ratings = modes.map(code => level.length === 1 ? `${code}${level} ${code}0${level}` : `${code}${level}`);
        return this.normalize(`${chart.stepmaker} ${ratings.join(' ')}`);
    }

    static normalize(text) {
        return text.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim();
    }

    find(filters, section, sort) {
        const words = CatalogSearch.normalize(filters.query).split(' ').filter(Boolean);
        const matches = [];
        const needsChart = section === 'charts' || filters.modes.size || filters.levels.size
            || filters.stepmaker || filters.newCharts;
        if (filters.minBpm != null && filters.maxBpm != null && filters.minBpm > filters.maxBpm) return matches;
        for (const {song, text, charts} of this.entries) {
            if (filters.categories.size && !filters.categories.has(song.category)) continue;
            if (filters.cuts.size && !filters.cuts.has(song.cut)) continue;
            if (filters.minBpm != null && (!song.bpmMax || song.bpmMax < filters.minBpm)) continue;
            if (filters.maxBpm != null && (!song.bpmMin || song.bpmMin > filters.maxBpm)) continue;

            const chartWords = words.filter(word => !text.includes(word));
            const songLabel = !filters.label || song.labels.includes(filters.label);
            if (!needsChart && songLabel && !chartWords.length) {
                matches.push({song, charts: song.charts});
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
                if (!chartWords.every(word => entry.text.includes(word))) continue;

                if (section === 'charts') matches.push({song, chart, charts: [chart]});
                else selected.push(chart);
            }
            if (selected.length) matches.push({song, charts: selected});
        }
        return this.sort(matches, sort);
    }

    sort(matches, sort) {
        const compare = CatalogSearch.collator.compare;
        const rank = item => this.order.get((item.chart ?? item.song).introduced);
        const highest = item => Math.max(0, ...item.charts.map(chart => chart.level ?? 0));
        return matches.sort((a, b) => {
            switch (sort) {
                case 'title': return compare(a.song.title, b.song.title);
                case 'artist': return compare(a.song.artist, b.song.artist) || compare(a.song.title, b.song.title);
                case 'bpm': return b.song.bpmMax - a.song.bpmMax;
                case 'level': return highest(b) - highest(a);
                case 'oldest': return rank(b) - rank(a) || a.song.id - b.song.id;
                default: return rank(a) - rank(b) || b.song.id - a.song.id;
            }
        });
    }
}
