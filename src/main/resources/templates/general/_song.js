"use strict";

class SongPresets {
    static languages = {en: 'English', kr: 'Korean', jp: 'Japanese'};
    static classicCodes = new Map([
        ['EASY', 'EZ'], ['NORMAL', ''], ['HARD', 'HD'], ['CRAZY', 'CZ'],
        ['FREESTYLE', 'FS'], ['NIGHTMARE', 'NM'],
        ['DOUBLE', ''], ['FULL DOUBLE', ''], ['HALF-DOUBLE', 'HDB'],
    ]);
    static operations = {
        UPDATE: 'Updated', EXISTS: 'Available', REVIVE: 'Revived', CROSS: 'Crossed over',
    };
    static chartChanges = {
        INSERT: {icon: 'added', label: 'Added'},
        CROSS: {icon: 'arrow', label: 'Crossed over'},
        REVIVE: {icon: 'reset', label: 'Returned'},
        DELETE: {icon: 'removed', label: 'Removed'},
        RERATE: {icon: 'rerate', label: 'Rerated'},
        UPDATE: {icon: 'history', label: 'Updated'},
        EXISTS: {icon: 'check', label: 'Exists'},
        RATING: {icon: 'steps', label: 'Rating'},
        LABEL: {icon: 'steps', label: 'Chart label'},
    };

    static tab(id) {
        return `<div class="song-tab" data-song="${id}">
                    <a>${Icons.svg('disc')}${Icons.svg('pin')}<span></span></a>
                    <button class="icon-button" type="button">${Icons.svg('close')}</button>
                </div>`;
    }

    static releaseName({mix, version}) {
        return mix.name + (version.name === 'default' ? '' : ` ${Fmt.patch(version)}`);
    }

    static release(release) {
        return Fmt.escape(this.releaseName(release));
    }

    static chartRelease(details, release, column) {
        if (!release) return 'Unknown';
        // The catalog lists all patches of the mix, newest first.
        const versions = details.catalog.versionsFor(release.mix.id);
        const boundary = column === 'first' ? versions[versions.length - 1] : versions[0];
        return release.version === boundary ? Fmt.escape(release.mix.name) : this.release(release);
    }

    static labels(labels) {
        return labels.map(label => `<span class="song-label">${Fmt.escape(label)}</span>`).join('');
    }

    static preview(image, title, large = true) {
        if (!image) return '<span class="artwork"></span>';
        return `<button type="button" class="open-art" aria-label="Enlarge ${Fmt.escape(title)}">
                    ${HtmlPresets.artwork(image, large)}
                    <span class="expand-art">${Icons.svg('expand')}</span>
                </button>`;
    }

    static facts(...items) {
        const fields = items.filter(([, value]) => value).map(([label, value]) =>
            `<div><dt>${label}</dt><dd>${Fmt.escape(value)}</dd></div>`);
        return fields.length ? `<dl>${fields.join('')}</dl>` : '';
    }

    static visuals(song) {
        if (!song.visualArtists.length) return '';
        const title = Fmt.escape(song.visualLines.join('\n'));
        return `<div class="song-visuals" title="${title}">Visuals: ${Fmt.escape(song.visualArtists.join(', '))}</div>`;
    }

    static overview(details) {
        const {song, titles, identifiers, appearance, activeCharts, isAvailable} = details;
        const alternate = titles.filter(item => item.text !== song.title).map(item =>
            `<span title="${this.languages[item.language]}">${Fmt.escape(item.text)}</span>`).join(' · ');
        const debut = details.catalog.debutMixName(song);
        const facts = this.facts(
            ['Cut', song.cut], ['Category', song.category], ['BPM', Fmt.bpm(song)],
            ['Game ID', identifiers.join(', ')],
        );
        const mixes = this.facts(['Debut', debut], ['Until', details.until?.name]);
        const jumps = activeCharts.map(chart => `<button type="button" data-jump="${chart.id}"
            title="${Fmt.escape(chart.stepmaker || 'Chart #' + chart.id)}">${HtmlPresets.rating(chart)}</button>`).join('');
        const note = appearance?.description;
        return `<div class="song-hero">
                    <div class="detail-cover">${this.preview(song.artwork, song.title)}</div>
                    <div class="song-info">
                        <h1 id="song-title" tabindex="-1">${Fmt.escape(song.title)}</h1>
                        ${alternate ? `<div class="alternate-titles">${alternate}</div>` : ''}
                        <div class="detail-artist">${Fmt.escape(song.artist)}</div>
                        ${this.visuals(song)}
                        <div class="song-facts">${facts}${mixes}</div>
                        ${jumps ? `<div class="chart-jumps" role="group" aria-label="Jump to chart">${jumps}</div>` : ''}
                        ${isAvailable && song.labels.length ? `<div class="song-labels">${this.labels(song.labels)}</div>` : ''}
                    </div>
                </div>
                ${note ? `<div class="release-note">${Icons.svg('info')}<span>${Fmt.escape(note)}</span></div>` : ''}`;
    }

    static charts(details, matches) {
        if (!details.charts.length) return '<div class="song-empty">No charts recorded.</div>';
        const modes = new Set(details.charts.map(({chart}) => chart.mode));
        const filters = ['All', ...details.catalog.modes.map(mode => mode.code).filter(code => modes.has(code))];
        if (modes.has('?')) filters.push('?');
        return `<div class="chart-modes" role="group" aria-label="Play modes">${filters.map(code =>
                    `<button type="button" data-mode="${Fmt.escape(code)}" title="${Fmt.escape(details.modes.get(code) ?? code)}"
                        aria-pressed="${code === 'All'}">${Fmt.escape(Fmt.mode(code))}</button>`).join('')}
                </div>
                ${this.chartTable(details, matches, true)}
                ${this.chartTable(details, matches, false)}`;
    }

    static chartTable(details, matches, active) {
        const rows = details.charts.filter(row => row.active === active);
        if (!rows.length) return '';
        return `<section class="chart-group" aria-label="${active ? 'This patch' : 'Other charts'}">
                    ${active ? '' : `<h3>Other charts <span>${rows.length}</span></h3>`}
                    <div class="chart-table">
                        <div class="chart-heading">
                            <span>Level</span><span>Stepmaker</span><span>First seen</span>
                            <span>Last seen</span>
                        </div>
                        ${rows.map(row => this.chart(details, row, matches)).join('')}
                    </div>
                </section>`;
    }

    static chart(details, {chart, previous, lastSeen}, matches) {
        const isMatch = matches.has(chart.id);
        const changed = previous ? `<small class="old-rating">was ${Fmt.escape(Fmt.mode(previous.mode))}${Fmt.level(previous.level)}</small>` : '';
        const mode = details.modes.get(chart.mode) ?? 'Unknown';
        const debut = details.releases.get(chart.introduced);
        return `<div class="chart-item" data-chart="${chart.id}" data-mode="${Fmt.escape(chart.mode)}">
                    <button type="button" class="detail-chart${isMatch ? ' match' : ''}" aria-expanded="false"
                            aria-controls="chart-${chart.id}">
                        <span class="chart-level">${HtmlPresets.rating(chart)}<span><span class="mode-name">${Fmt.escape(mode)}</span>${changed}</span></span>
                        <span class="chart-author">${Fmt.escape(chart.stepmaker)}</span>
                        <span class="chart-debut">${this.chartRelease(details, debut, 'first')}</span>
                        <span class="chart-last-seen">${this.chartRelease(details, lastSeen, 'last')}</span>
                        <span class="chart-labels">${this.labels(chart.labels)}</span>
                        ${Icons.svg('chevron')}
                    </button>
                    <div class="chart-detail" id="chart-${chart.id}" hidden></div>
                </div>`;
    }

    static youtubeRating(details, {record, chart, active, lastSeen}) {
        // Use the release that supplied the displayed rating, including for Other charts.
        const release = active ? details.current : lastSeen ?? details.current;
        if (details.catalog.isBeforeFiesta(release.version)) {
            const another = chart.labels.includes('ANOTHER');
            const terms = another ? ['ANOTHER'] : [];
            for (const label of chart.labels) {
                if (!this.classicCodes.has(label)) continue;
                terms.push(label.replace('-', ' '));
                const code = this.classicCodes.get(label);
                if (code) terms.push(code);
                if (another && code) terms.push(`A${code}`);
            }
            if (terms.length) return terms.join(' ');

            const note = release.patch.latest(record.history)?.description;
            const mode = details.modes.get(chart.mode);
            if (note === 'Available in Division mode.') return 'Division';
            if (note === 'Available in eXtra eXpert mode.') return `eXtra eXpert XX ${mode}`;
            return mode ?? '';
        }
        const mode = chart.mode === 'HDB' && details.branch(release) !== 'infinity' ? 'HD' : chart.mode;
        return mode === '?' ? '' : `${mode}${chart.level ?? ''}`;
    }

    static chartDetail(details, row) {
        const {record} = row;
        const history = details.history(record);
        const {title, cut} = details.song;
        const variant = cut !== 'Arcade' && !title.toLowerCase().includes(cut.toLowerCase()) ? cut : '';
        const query = ['Pump It Up', title, variant, this.youtubeRating(details, row)].filter(Boolean).join(' ');
        const params = new URLSearchParams({search_query: query});
        return `<div class="chart-detail-head">
                    <strong>Chart #${record.id}</strong>
                    <a class="secondary" href="https://www.youtube.com/results?${params}" target="_blank"
                       rel="noopener noreferrer" title="Search YouTube for ${Fmt.escape(query)}">
                        ${Icons.svg('youtube')}YouTube
                    </a>
                </div>
                ${history.length ? this.timeline(details, history) : '<p class="tab-caption">No history recorded.</p>'}`;
    }

    static versions(details) {
        const groups = details.versionsByMix();
        return `<p class="tab-caption">Available in ${groups.size} ${groups.size === 1 ? 'mix' : 'mixes'} and
                    ${details.available.length} ${details.available.length === 1 ? 'patch' : 'patches'}</p>
                ${[...groups].map(([mix, releases]) => `<div class="mix-releases">
                    <h3>${Fmt.escape(mix.name)}</h3>
                    <div>${releases.map(({version}) => `<button type="button" data-patch="${version.id}"
                        aria-pressed="${version.id === details.current.version.id}">${Fmt.escape(Fmt.patch(version))}</button>`).join('')}</div>
                </div>`).join('')}`;
    }

    static history(details) {
        return `<div class="history-toolbar">
                    <p class="tab-caption">Song history</p>
                    <div class="history-filters">
                        <label class="picker">
                            <select id="event-branch" aria-label="History branch">
                                <option value="">All branches</option>
                                <option value="main">Main branch</option>
                                <option value="infinity">Infinity</option>
                                <option value="prime-je">Prime JE</option>
                            </select>${Icons.svg('chevron')}
                        </label>
                        <label class="picker">
                            <select id="event-type" aria-label="History type">
                                <option value="">All events</option>
                                <option value="Appearance">Availability</option>
                                <option>Song</option>
                                <option>Charts</option>
                                <hr>
                                <option>Artwork</option>
                                <option>BPM</option>
                                <option>Category</option>
                                <option>Game ID</option>
                                <option>Label</option>
                                <option>Title</option>
                                <option>Visuals</option>
                            </select>${Icons.svg('chevron')}
                        </label>
                    </div>
                </div>${this.timeline(details, details.history())}
                <div id="history-empty" class="song-empty" role="status" hidden>No events match these filters.</div>`;
    }

    static timeline(details, groups) {
        return `<div class="timeline">${groups.map(({release, events}) => `
            <div class="timeline-entry" data-branch="${details.branch(release)}">
                <button type="button" data-patch="${release.version.id}" aria-current="${release === details.current}">
                    ${this.release(release)} ${Icons.svg('arrow')}
                </button>
                <div>${events.map(event => this.event(event, details.mixes)).join('')}</div>
            </div>`).join('')}</div>`;
    }

    static availability({operation, isChart, withSong, songRemains, gap, description}) {
        const subject = isChart ? 'Chart' : 'Song';
        let icon, title, context;
        switch (operation) {
            case 'INSERT':
                icon = 'added';
                title = withSong ? 'Chart added with the song' : `${subject} added`;
                break;
            case 'DELETE':
                icon = 'removed';
                title = withSong ? 'Removed with the song' : `${subject} removed`;
                if (songRemains) context = 'Song still available';
                break;
            case 'REVIVE':
                icon = 'reset';
                if (gap?.mixes) {
                    title = gap.mixes === 1 ? 'Back after one mix' : `Back after ${gap.mixes} mixes`;
                } else {
                    title = withSong ? 'Returned with the song' : `${subject} returned`;
                }
                if (gap) context = `Last seen in ${this.releaseName(gap.lastSeen)}`;
                break;
            case 'CROSS':
                icon = 'arrow';
                title = withSong ? 'Crossed over with the song' : `${subject} crossed over`;
                break;
            case 'EXISTS':
                icon = 'check';
                title = `${subject} exists`;
                break;
            default:
                icon = 'history';
                title = operation === 'UPDATE' ? `${subject} updated` : operation;
        }
        return `<div class="history-event" data-type="Appearance" data-operation="${Fmt.escape(operation)}">
                    ${Icons.svg(icon)}
                    <div>
                        <strong>${Fmt.escape(title)}</strong>
                        ${context ? `<span>${Fmt.escape(context)}</span>` : ''}
                        ${description ? `<p>${Fmt.escape(description)}</p>` : ''}
                    </div>
                </div>`;
    }

    static ratingChange(row) {
        const rating = HtmlPresets.rating(row);
        return row.previous ? `${HtmlPresets.rating(row.previous)}${Icons.svg('arrow')}${rating}` : rating;
    }

    static chartEvent({operation, release, charts, description, tags = []}, songId) {
        const {icon, label} = this.chartChanges[operation];
        const buttons = charts.map(chart => {
            const title = `Chart #${chart.id} · ${this.releaseName(release)}`;
            if (songId != null) {
                const rating = chart.mode ? this.ratingChange(chart) : `<span class="song-label">Chart #${chart.id}</span>`;
                return `<a href="${Fmt.songUrl(songId, chart.id)}" data-patch="${release.version.id}"
                           title="${Fmt.escape(title)}">${rating}</a>`;
            }
            return `<button type="button" data-chart="${chart.id}" data-patch="${release.version.id}"
                        title="${Fmt.escape(title)}">${this.ratingChange(chart)}</button>`;
        }).join('');
        const labels = tags.map(tag => `<span class="song-label">${this.historyValue(tag, tag.name)}</span>`).join('');
        return `<div class="history-event" data-type="Charts" data-operation="${operation}">
                    <span>${Icons.svg(icon)}${label}</span>
                    <div class="chart-jumps" role="group" aria-label="Charts ${label.toLowerCase()}">
                        ${buttons}${labels}${description ? `<p>${Fmt.escape(description)}</p>` : ''}
                    </div>
                </div>`;
    }

    static historyField(row, format) {
        const text = format(row);
        if (!row.previous) return this.historyValue(row, text);
        const previous = format(row.previous);
        if (previous === text) return Fmt.escape(text);
        return `<span class="value-change"><span class="muted">${Fmt.escape(previous)}</span>
                    <span>${Icons.svg('arrow')}${Fmt.escape(text)}</span></span>`;
    }

    static historyValue({operation}, text) {
        const value = Fmt.escape(text);
        if (operation === 'DELETE') return `<del>${value}</del>`;
        if (!operation || operation === 'INSERT') return value;
        return `${Fmt.escape(this.operations[operation] ?? operation)} · ${value}`;
    }

    static artworkName(mixes, image) {
        if (image.mixId == null) return 'Original';
        const mix = mixes.get(image.mixId).name;
        return image.series ? `${mix} ${image.series}` : mix;
    }

    static artworkEvent(mixes, {card, previous, operation}) {
        const preview = (image, text = '') => {
            const title = Fmt.escape(`${this.artworkName(mixes, image)} · ${image.file}`);
            return `<button type="button" class="open-art" data-original="${HtmlPresets.artworkUrl(image, true)}"
                        title="${title}" aria-label="Enlarge ${title}">${HtmlPresets.artwork(image)}${text}</button>`;
        };
        if (!previous) return preview(card, this.historyValue({operation}, card.file));
        const arrow = Icons.svg('arrow');
        const name = Fmt.escape(card.file);
        if (previous.card.file === card.file) {
            return `<div class="artwork-change">${preview(previous.card)}${arrow}${preview(card)}<span>${name}</span></div>`;
        }
        const oldName = `<span class="muted">${Fmt.escape(previous.card.file)}</span>`;
        return `<div class="artwork-change renamed">${preview(previous.card, oldName)}${arrow}${preview(card, name)}</div>`;
    }

    static event({type, row}, mixes) {
        let value;
        switch (type) {
            case 'Appearance': return this.availability(row);
            case 'Charts': return this.chartEvent(row);
            case 'Rating': value = this.ratingChange(row); break;
            case 'Title': value = this.historyField(row, title => title.text); break;
            case 'BPM': value = this.historyField(row, bpm => Fmt.bpm({bpmMin: bpm.min, bpmMax: bpm.max})); break;
            case 'Category':
            case 'Game ID':
            case 'Label': value = this.historyField(row, item => item.name); break;
            case 'Visuals': value = row.lines.map(line => this.historyValue(row, line)).join('<br>'); break;
            case 'Artwork': value = this.artworkEvent(mixes, row); break;
        }
        const label = type === 'Rating' && row.previous ? 'Rerate' : type;
        return `<div class="history-event" data-type="${type}">
                    <span>${label}</span><div>${value}${row.description ? `<p>${Fmt.escape(row.description)}</p>` : ''}</div>
                </div>`;
    }

    static artwork(details) {
        const items = [];
        const selected = details.song.artwork;
        const groups = new Map();
        for (const card of details.source.cards) {
            if (!groups.has(card.file)) groups.set(card.file, []);
            groups.get(card.file).push(card);
        }
        for (const [file, cards] of groups) {
            const add = (name, image, large = true) => {
                const current = large && image === selected;
                items.push(`<figure>${this.preview(image, name, large)}
                    <figcaption>${Fmt.escape(name)}${current ? '<span>Selected</span>' : ''}</figcaption>
                    <small>${Fmt.escape(file)} <span class="file-size"></span></small></figure>`);
            };
            for (const card of cards.slice().reverse()) {
                if (card.hasLarge) add(this.artworkName(details.mixes, card), card);
            }
            add('Thumbnail', selected.file === file ? selected : details.current.patch.songArtwork(cards), false);
        }
        return items.length ? `<div class="artwork-grid">${items.join('')}</div>` : '<div class="song-empty">No artwork recorded.</div>';
    }
}
