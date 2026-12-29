"use strict";

class PatchChanges {
    static songTypes = {INSERT: 'New songs', CROSS: 'Song crossovers', REVIVE: 'Returning songs', DELETE: 'Removed songs'};
    static chartTypes = {
        INSERT: 'New charts', CROSS: 'Chart crossovers', REVIVE: 'Returning charts', DELETE: 'Removed charts',
        RERATE: 'Rerated charts', UPDATE: 'Updated charts', EXISTS: 'Existing charts', RATING: 'Chart ratings', LABEL: 'Chart labels',
    };

    constructor(catalog, release) {
        this.release = release;
        this.parent = catalog.releases.get(release.version.parentId);
        this.items = [];
        const order = Object.keys(PatchChanges.songTypes);
        // A removal or a metadata change can belong to a song outside the playable roster.
        for (const source of catalog.songs) {
            const details = new SongDetails(catalog, source);
            const events = [];
            details.songEvents((type, rows) => {
                for (const row of rows) {
                    if (row.versionId === release.version.id) events.push({type, row});
                }
            });
            const chartEvents = this.chartEvents(details);
            if (!events.length && !chartEvents.length) continue;

            const operation = events.find(event => event.type === 'Appearance')?.row.operation;
            const patch = operation === 'DELETE' && this.parent ? this.parent.patch : release.patch;
            const song = new Song(source, patch, patch.introduced(source.history));
            const rank = order.indexOf(operation);
            const titles = [song.title, ...song.titles].map(CatalogSearch.normalize);
            const fields = [titles, [CatalogSearch.normalize(song.artist)]];
            this.items.push({song, events, chartEvents, operation, fields, rank: rank < 0 ? order.length : rank});
        }
        this.items.sort((a, b) => a.rank - b.rank || CatalogSearch.collator.compare(a.song.title, b.song.title));
    }

    chartEvents(details) {
        const events = [];
        const current = this.release;
        const inPatch = row => row.versionId === current.version.id;
        for (const record of details.source.charts) {
            const change = record.history.find(inPatch);
            const rating = record.ratings.find(inPatch);
            const tags = record.labels.filter(inPatch);
            if (!change && !rating && !tags.length) continue;

            // Each chart appears once, but stays discoverable under every applicable filter.
            const operations = [];
            if (change) operations.push(change.operation);
            const ratingChange = rating && details.ratingChange(rating, record.ratings);
            const rerate = ratingChange?.previous ? ratingChange : null;
            if (rerate) operations.push('RERATE');
            else if (rating && !change) operations.push('RATING');
            if (tags.length) operations.push('LABEL');

            // A chart can be rerated in the same patch that removes it.
            const release = change?.operation === 'DELETE' && this.parent ? this.parent : current;
            events.push({
                id: record.id, operations, release, description: change?.description, tags,
                rating: release.patch.latest(record.ratings), rerate,
            });
        }
        return events;
    }

    chartGroups(events, filter) {
        const groups = [];
        const showLabels = !filter || filter === 'LABEL';
        const showRerates = !filter || filter === 'RERATE';
        for (const event of events) {
            if (filter && !event.operations.includes(filter)) continue;
            const operation = filter ?? event.operations[0];
            const release = operation === 'RERATE' ? this.release : event.release;
            const description = operation === 'RERATE' || operation === 'LABEL' ? null : event.description;
            const tags = showLabels ? event.tags : [];
            let group = groups.find(row => row.operation === operation && row.release === release
                && row.description === description && row.tags.length === tags.length
                && row.tags.every((tag, i) => tag.name === tags[i].name && tag.operation === tags[i].operation));
            if (!group) {
                group = {operation, release, description, tags, charts: []};
                groups.push(group);
            }
            const rating = showRerates && event.rerate ? event.rerate : event.rating;
            group.charts.push({id: event.id, ...rating});
        }
        for (const group of groups) this.release.patch.sortCharts(group.charts);
        const order = Object.keys(PatchChanges.chartTypes);
        return groups.sort((a, b) => order.indexOf(a.operation) - order.indexOf(b.operation));
    }

    filters() {
        const options = [{value: '', label: 'All changes'}];
        for (const [value, label] of Object.entries(PatchChanges.songTypes)) {
            if (this.items.some(item => item.operation === value)) options.push({value, label});
        }
        const types = new Set(this.items.flatMap(item => item.events.map(event => event.type)));
        const operations = new Set(this.items.flatMap(item => item.chartEvents.flatMap(event => event.operations)));
        if (types.size) options.push({value: 'Song', label: 'Song changes'});
        for (const type of ['Artwork', 'Visuals']) {
            if (types.has(type)) options.push({value: type, label: type});
        }
        if (operations.size) options.push({value: 'Charts', label: 'Chart changes'});
        for (const [operation, label] of Object.entries(PatchChanges.chartTypes)) {
            if (operations.has(operation)) options.push({value: `Charts:${operation}`, label});
        }
        return options;
    }

    find(query, type) {
        const words = CatalogSearch.wordMatchers(CatalogSearch.normalize(query));
        const chartFilter = type?.split(':')[1];
        const items = [];
        for (const item of this.items) {
            if (!words.every(test => test(item.fields))) continue;
            const all = !type || type === item.operation;
            const events = all || type === 'Song' ? item.events : item.events.filter(event => type === event.type);
            const charts = all || type === 'Charts' || chartFilter ? this.chartGroups(item.chartEvents, chartFilter) : [];
            if (events.length || charts.length) items.push({...item, events, charts});
        }
        return items;
    }
}
