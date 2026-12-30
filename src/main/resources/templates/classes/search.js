"use strict";

class CatalogSearch {
    static collator = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});
    static rank = {exactTitle: 0, titleStart: 1, title: 2, artist: 3, chart: 4};

    constructor(catalog, version, songs = catalog.songsAt(version.id)) {
        this.catalog = catalog;
        this.songs = songs;
        this.version = version;
        this.order = new Map(catalog.versions.map((patch, index) => [patch.id, index]));
        this.entries = songs.map(song => {
            const titles = CatalogSearch.titleVariants([song.title, ...song.titles]);
            // Each field can have several equivalent spellings, such as S5 and S05.
            const fields = [titles, [CatalogSearch.normalize(song.artist)], [CatalogSearch.normalize(song.identifier)]];
            if (song.visualArtists.length) fields.push([CatalogSearch.normalize(song.visualArtists.join(' '))]);
            return {
                song, titles, fields,
                charts: song.charts.map(chart => ({
                    chart,
                    fields: [...fields, ...CatalogSearch.chartFields(chart)],
                })),
            };
        });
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
                charts: details.charts.map(({chart, active, lastSeen}) => active ? chart : {...chart, other: true, lastSeen}),
            };
        });
        return new CatalogSearch(catalog, version, songs);
    }

    static chartFields(chart) {
        const mode = Fmt.mode(chart.mode);
        const level = Fmt.level(chart.level);
        const modes = mode === chart.mode ? [mode] : [mode, chart.mode];
        const ratings = modes.flatMap(code => level.length === 1
            ? [`${code}${level}`, `${code}0${level}`] : [`${code}${level}`]);
        const stepmaker = [this.normalize(chart.stepmaker)];
        return [stepmaker, ratings.map(this.normalize)];
    }

    static normalize(text) {
        return text.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim();
    }

    static titleVariants(titles) {
        const variants = new Set();
        for (const title of titles) {
            const text = this.normalize(title);
            variants.add(text);
            // Index spaced digits together without turning names like "Monkey Fingers 2" into an S2 match.
            variants.add(text.replace(/(\d) (?=\d)/g, '$1'));
        }
        return [...variants];
    }

    static wordMatchers(query) {
        const counts = new Map();
        for (const word of query.split(' ')) {
            if (word) counts.set(word, (counts.get(word) ?? 0) + 1);
        }
        const terms = Array.from(counts, ([word, count]) => ({
            word, count,
            test: count === 1 ? text => text.includes(word) : text => text.split(word, count + 1).length > count,
        })).sort((a, b) => b.word.length - a.word.length);

        // Only words that can share characters need to be matched together.
        // Independent words can still match different translations of a title.
        const groups = [];
        for (const term of terms) {
            const group = [];
            for (let i = groups.length - 1; i >= 0; i--) {
                if (groups[i].some(other => this.overlap(other.word, term.word))) {
                    group.push(...groups[i]);
                    groups.splice(i, 1);
                }
            }
            group.push(term);
            groups.push(group);
        }
        return groups.map(group => group.length === 1
            ? fields => fields.some(values => values.some(group[0].test))
            : fields => this.matches(group, fields));
    }

    static overlap(longer, shorter) {
        if (longer.includes(shorter)) return true;
        for (let i = 1; i < shorter.length; i++) {
            if (longer.endsWith(shorter.slice(0, i)) || longer.startsWith(shorter.slice(i))) return true;
        }
        return false;
    }

    static matches(words, fields) {
        if (!words.every(term => fields.some(values => values.some(term.test)))) return false;
        const available = fields.slice();
        function place(index, repeatField = -1, start = 0, count = words[index].count) {
            const {word, test} = words[index];
            if (index === words.length - 1) return available.some(values => values.some(test));

            for (let i = 0; i < available.length; i++) {
                if (repeatField !== -1 && i !== repeatField) continue;
                const values = available[i];
                for (const text of values) {
                    for (let pos = text.indexOf(word, start); pos >= 0; pos = text.indexOf(word, pos + 1)) {
                        if (pos + count * word.length > text.length) break;
                        // Keep this spelling and separate the unused parts so a match
                        // cannot reuse the same characters or span the gap.
                        available[i] = [text.slice(0, pos) + ' ' + text.slice(pos + word.length)];
                        if (count > 1 ? place(index, i, pos + 1, count - 1) : place(index + 1)) return true;
                    }
                }
                available[i] = values;
            }
            return false;
        }
        return place(0);
    }

    static relevance(titles, query, words, chartWords) {
        if (!query) return null;
        if (titles.includes(query)) return this.rank.exactTitle;
        if (titles.some(title => title.startsWith(query))) return this.rank.titleStart;
        if (chartWords.length) return this.rank.chart;
        for (const title of titles) {
            const field = [title];
            if (words.every(test => test([field]))) return this.rank.title;
        }
        return this.rank.artist;
    }

    find(filters, section, sort) {
        const query = CatalogSearch.normalize(filters.query);
        const words = CatalogSearch.wordMatchers(query);
        const matches = [];
        const matchesAny = (selected, values) => !selected.size || values.some(value => selected.has(value));
        const needsChart = section === 'charts' || filters.levelsByMode.size
            || filters.chartDebuts.size || filters.stepmakers.size || filters.newCharts;
        if (filters.minBpm != null && filters.maxBpm != null && filters.minBpm > filters.maxBpm) return matches;
        for (const {song, titles, fields, charts} of this.entries) {
            if (filters.categories.size && !filters.categories.has(song.category)) continue;
            if (filters.cuts.size && !filters.cuts.has(song.cut)) continue;
            if (filters.songDebuts.size && !filters.songDebuts.has(this.catalog.debutMixName(song))) continue;
            if (!matchesAny(filters.artists, song.artists)) continue;
            if (!matchesAny(filters.visuals, song.visualArtists)) continue;
            if (filters.minBpm != null && (!song.bpmMax || song.bpmMax < filters.minBpm)) continue;
            if (filters.maxBpm != null && (!song.bpmMin || song.bpmMin > filters.maxBpm)) continue;

            const chartWords = words.filter(test => !test(fields));
            const songLabel = matchesAny(filters.labels, song.labels);
            const relevance = CatalogSearch.relevance(titles, query, words, chartWords);
            if (!needsChart && songLabel && !chartWords.length) {
                matches.push(this.songMatch(song, relevance));
                continue;
            }
            const selected = [];
            // All chart predicates have to match the same chart, even in the grouped song view.
            for (const entry of charts) {
                const chart = entry.chart;
                if (filters.levelsByMode.size) {
                    const levels = filters.levelsByMode.get(chart.mode);
                    if (!levels || (levels.size && !levels.has(Fmt.level(chart.level)))) continue;
                }
                if (filters.chartDebuts.size && !filters.chartDebuts.has(this.catalog.debutMixName(chart))) continue;
                if (!matchesAny(filters.stepmakers, chart.stepmakers)) continue;
                if (!songLabel && !matchesAny(filters.labels, chart.labels)) continue;
                if (filters.newCharts && chart.introduced !== this.version.id) continue;
                if (!chartWords.every(test => test(entry.fields))) continue;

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
