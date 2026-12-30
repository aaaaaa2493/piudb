"use strict";

class CatalogSearch {
    static collator = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});
    static rank = {exactTitle: 0, alternateTitle: 1, titleStart: 2, titleWord: 3, title: 4, artist: 5, chart: 6, typo: 7};

    constructor(catalog, version, songs = catalog.songsAt(version.id)) {
        this.catalog = catalog;
        this.songs = songs;
        this.version = version;
        this.order = new Map(catalog.versions.map((patch, index) => [patch.id, index]));
        const stepmakers = new Map();
        this.entries = songs.map(song => {
            const fields = CatalogSearch.songFields(song, catalog.song(song.id));
            fields.push({values: [CatalogSearch.normalize(song.identifier)]});
            if (song.visualArtists.length) fields.push(CatalogSearch.textField([song.visualArtists.join(' ')]));
            return {
                song, fields,
                charts: song.charts.map(chart => ({
                    chart,
                    fields: [...fields, ...CatalogSearch.chartFields(chart, stepmakers)],
                })),
            };
        });
        this.vocabulary = CatalogSearch.vocabulary(this.entries, stepmakers.values());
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

    static chartFields(chart, stepmakers) {
        const mode = Fmt.mode(chart.mode);
        const level = Fmt.level(chart.level);
        const modes = mode === chart.mode ? [mode] : [mode, chart.mode];
        const ratings = modes.flatMap(code => level.length === 1
            ? [`${code}${level}`, `${code}0${level}`] : [`${code}${level}`]);
        if (!stepmakers.has(chart.stepmaker)) stepmakers.set(chart.stepmaker, this.textField([chart.stepmaker]));
        return [stepmakers.get(chart.stepmaker), {values: ratings.map(this.normalize)}];
    }

    static normalize(text) {
        return text.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim();
    }

    static compact(text) {
        return text.replace(/[\s\p{Pd}._'’·:/,()[\]]+/gu, '');
    }

    static textField(names) {
        const values = [...new Set(names.map(this.normalize))];
        const joined = [...new Set(values.map(text => this.compact(text) || text))];
        const words = new Set(joined);
        for (const text of values) {
            for (const word of text.match(/[\p{L}\p{N}]+/gu) ?? []) words.add(word);
        }
        return {values, joined, words};
    }

    static songFields(song, source) {
        // Historical names are aliases of the same song, independent of the playable roster.
        const titles = this.textField([song.title, ...source.titles.map(title => title.text)]);
        return [titles, this.textField([song.artist])];
    }

    static vocabulary(entries, stepmakers = []) {
        const words = new Map();
        const add = field => {
            if (!field.words) return;
            for (const word of field.words) {
                // Count letters in the composed spelling, including Hangul syllables.
                if (!words.has(word) && /^\p{L}+$/u.test(word)) words.set(word, [...word.normalize()]);
            }
        };
        for (const entry of entries) entry.fields.forEach(add);
        for (const field of stepmakers) add(field);
        return words;
    }

    static term(word, count) {
        const test = count === 1 ? text => text.includes(word) : text => text.split(word, count + 1).length > count;
        return {word, count, test};
    }

    static isRating(word) {
        return /^(?:s|d|sp|dp|h|hdb|c|r)\d+$/.test(word);
    }

    static wordMatchers(query) {
        const counts = new Map();
        for (const word of query.split(' ')) {
            if (word) counts.set(word, (counts.get(word) ?? 0) + 1);
        }
        const terms = Array.from(counts, ([word, count]) => ({
            ...this.term(word, count), joined: this.term(this.compact(word) || word, count),
        })).sort((a, b) => b.word.length - a.word.length);

        // Only words that can share characters need to be matched together.
        // Independent words can still match different translations of a title.
        const groups = [];
        for (const term of terms) {
            const group = [];
            for (let i = groups.length - 1; i >= 0; i--) {
                if (groups[i].some(other => this.overlap(other.word, term.word)
                    || this.overlap(other.joined.word, term.joined.word))) {
                    group.push(...groups[i]);
                    groups.splice(i, 1);
                }
            }
            group.push(term);
            groups.push(group);
        }
        return groups.map(group => {
            // Joining "Monkey Fingers 2" must not create an S2 chart match.
            const join = !group.some(({word}) => this.isRating(word));
            const compact = group.map(term => term.joined);
            if (group.length === 1) {
                return fields => fields.some(field => field.values.some(group[0].test)
                    || (join && field.joined?.some(compact[0].test)));
            }
            return fields => this.matches(group, fields.map(field => field.values))
                || (join && this.matches(compact, fields.map(field => field.joined ?? field.values)));
        });
    }

    static overlap(longer, shorter) {
        if (longer.length < shorter.length) return this.overlap(shorter, longer);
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

    static relevance(titles, query, byChart) {
        if (!query.title) return null;
        if (titles.joined[0] === query.joined) return this.rank.exactTitle;
        if (titles.joined.includes(query.joined)) return this.rank.alternateTitle;
        if (titles.joined.some(title => title.startsWith(query.joined))) return this.rank.titleStart;
        if (titles.words.has(query.title)) return this.rank.titleWord;
        if (byChart) return this.rank.chart;
        return query.matches([titles]) ? this.rank.title : this.rank.artist;
    }

    find(filters, section, sort) {
        const query = new SearchQuery(filters.query, this.vocabulary);
        const matches = [];
        const {excluded} = filters;
        const matchesValue = (selected, omitted, value) => (!selected.size || selected.has(value)) && !omitted.has(value);
        const overlaps = (set, values) => set.size && values.some(value => set.has(value));
        const matchesAny = (selected, omitted, values) =>
            (!selected.size || overlaps(selected, values)) && !overlaps(omitted, values);
        const needsChart = section === 'charts' || filters.levelsByMode.size
            || filters.chartDebuts.size || filters.stepmakers.size || filters.newCharts;
        const excludesCharts = excluded.chartDebuts.size || excluded.stepmakers.size || excluded.labels.size;
        if (filters.minBpm != null && filters.maxBpm != null && filters.minBpm > filters.maxBpm) return matches;
        for (const {song, fields, charts} of this.entries) {
            if (!matchesValue(filters.categories, excluded.categories, song.category)) continue;
            if (!matchesValue(filters.cuts, excluded.cuts, song.cut)) continue;
            if (!matchesValue(filters.songDebuts, excluded.songDebuts, this.catalog.debutMixName(song))) continue;
            if (!matchesAny(filters.artists, excluded.artists, song.artists)) continue;
            if (!matchesAny(filters.visuals, excluded.visuals, song.visualArtists)) continue;
            if (overlaps(excluded.labels, song.labels)) continue;
            if (filters.minBpm != null && (!song.bpmMax || song.bpmMax < filters.minBpm)) continue;
            if (filters.maxBpm != null && (!song.bpmMin || song.bpmMin > filters.maxBpm)) continue;

            const distance = query.matchDistance(fields);
            const songLabel = !filters.labels.size || overlaps(filters.labels, song.labels);
            const relevance = CatalogSearch.relevance(fields[0], query, distance !== 0);
            if (!needsChart && (!excludesCharts || !charts.length) && songLabel && distance !== Infinity) {
                matches.push(this.songMatch(song, relevance, distance));
                continue;
            }
            const selected = [];
            let bestDistance = Infinity;
            // All chart predicates have to match the same chart, even in the grouped song view.
            for (const entry of charts) {
                const chart = entry.chart;
                if (filters.levelsByMode.size) {
                    const levels = filters.levelsByMode.get(chart.mode);
                    if (!levels || (levels.size && !levels.has(Fmt.level(chart.level)))) continue;
                }
                if (!matchesValue(filters.chartDebuts, excluded.chartDebuts, this.catalog.debutMixName(chart))) continue;
                if (!matchesAny(filters.stepmakers, excluded.stepmakers, chart.stepmakers)) continue;
                if (overlaps(excluded.labels, chart.labels) || (!songLabel && !overlaps(filters.labels, chart.labels))) continue;
                if (filters.newCharts && chart.introduced !== this.version.id) continue;
                const chartDistance = distance === 0 ? 0 : query.matchDistance(entry.fields);
                if (chartDistance === Infinity) continue;

                if (section === 'charts') {
                    matches.push({song, chart, charts: [chart], other: !!chart.other, distance: chartDistance,
                        relevance: chartDistance ? CatalogSearch.rank.typo : relevance});
                } else {
                    selected.push(chart);
                    bestDistance = Math.min(bestDistance, chartDistance);
                }
            }
            if (selected.length) matches.push(this.songMatch(song, relevance, bestDistance, selected));
        }
        return this.sort(matches, sort);
    }

    songMatch(song, relevance, distance, selected) {
        // Keep one card per song, even when both groups contain matching charts.
        const charts = selected ?? song.charts;
        const current = charts.filter(chart => !chart.other);
        const other = selected ? !current.length : !!song.other;
        return {song, charts: other ? charts : current, other, distance,
            relevance: distance ? CatalogSearch.rank.typo : relevance};
    }

    sort(matches, sort) {
        const compare = CatalogSearch.collator.compare;
        const release = item => this.order.get((item.chart ?? item.song).introduced);
        const newest = (a, b) => release(a) - release(b) || b.song.id - a.song.id;
        const highest = item => Math.max(0, ...item.charts.map(chart => chart.level ?? 0));
        return matches.sort((a, b) => {
            if (sort === 'relevance' && a.distance !== b.distance) return a.distance - b.distance;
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

class SearchQuery {
    constructor(value, vocabulary) {
        const text = CatalogSearch.normalize(value);
        this.terms = text.split(' ').filter(term => CatalogSearch.compact(term));
        this.words = CatalogSearch.wordMatchers(this.terms.join(' ') || text);
        // A rating still filters charts, but should not lower the rank of an exact title.
        this.title = this.terms.filter(term => !CatalogSearch.isRating(term)).join(' ') || text;
        this.joined = CatalogSearch.compact(this.title) || this.title;
        this.corrections = new Map();
        this.alternatives = [];
        // A known word like "dream" should not pull in every chart by J. Dread.
        for (const [index, term] of this.terms.entries()) {
            const word = CatalogSearch.compact(term);
            if (vocabulary.has(word) || !/^\p{L}+$/u.test(word)) continue;
            const letters = [...word.normalize()];
            if (letters.length < 5) continue;
            const limit = letters.length < 8 ? 1 : letters.length < 12 ? 2 : 3;
            const candidates = [];
            for (const [name, target] of vocabulary) {
                if (Math.abs(letters.length - target.length) > limit) continue;
                const distance = SearchQuery.damerauLevenshtein(letters, target, limit);
                if (distance <= limit) candidates.push({name, distance});
            }
            candidates.sort((a, b) => a.distance - b.distance);
            if (candidates.length) this.alternatives.push({index, word, candidates});
        }
    }

    matches(fields) {
        return this.words.every(test => test(fields));
    }

    matchDistance(fields) {
        if (this.matches(fields)) return 0;
        let distance = 0;
        let corrected;
        for (const {index, word, candidates} of this.alternatives) {
            if (fields.some(field => field.joined?.some(text => text.includes(word)))) continue;
            // Only text fields have words. Game IDs and chart ratings stay literal.
            const replacement = candidates.find(({name}) => fields.some(field => field.words?.has(name)));
            if (!replacement) return Infinity;
            if (!corrected) corrected = this.terms.slice();
            corrected[index] = replacement.name;
            distance += replacement.distance;
        }
        if (!corrected) return Infinity;
        // Recheck the whole query so repeated or overlapping words still need distinct matches.
        const text = corrected.join(' ');
        if (!this.corrections.has(text)) this.corrections.set(text, CatalogSearch.wordMatchers(text));
        return this.corrections.get(text).every(test => test(fields)) ? distance : Infinity;
    }

    static damerauLevenshtein(a, b, limit) {
        const rows = [Array.from({length: b.length + 1}, (_, j) => j)];
        const lastRow = new Map();
        for (let i = 1; i <= a.length; i++) {
            const previous = rows[i - 1];
            const row = [i];
            let best = i;
            let lastColumn = 0;
            for (let j = 1; j <= b.length; j++) {
                const equal = a[i - 1] === b[j - 1];
                let cost = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (equal ? 0 : 1));
                // A transposition may also involve deletions or insertions between the two letters.
                const from = lastRow.get(b[j - 1]);
                if (from && lastColumn) {
                    const skipped = (i - from - 1) + (j - lastColumn - 1);
                    cost = Math.min(cost, rows[from - 1][lastColumn - 1] + skipped + 1);
                }
                if (equal) lastColumn = j;
                row.push(cost);
                best = Math.min(best, cost);
            }
            if (best > limit) return Infinity;
            rows.push(row);
            lastRow.set(a[i - 1], i);
        }
        return rows[a.length][b.length];
    }
}
