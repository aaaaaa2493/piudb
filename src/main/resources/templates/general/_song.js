"use strict";

class SongPresets {
    static languages = {en: 'English', kr: 'Korean', jp: 'Japanese'};
    static operations = {
        INSERT: 'Introduced', DELETE: 'Removed', UPDATE: 'Updated',
        EXISTS: 'Available', REVIVE: 'Revived', CROSS: 'Crossed over',
    };

    static tab(id) {
        return `<div class="song-tab" data-song="${id}">
                    <a>${Icons.svg('disc')}${Icons.svg('pin')}<span></span></a>
                    <button class="icon-button" type="button">${Icons.svg('close')}</button>
                </div>`;
    }

    static releaseName({mix, version}) {
        return mix.name + (version.name === 'default' ? '' : ` ${version.name}`);
    }

    static release(release) {
        return Fmt.escape(this.releaseName(release));
    }

    static labels(labels) {
        return labels.map(label => `<span class="song-label">${Fmt.escape(label)}</span>`).join('');
    }

    static preview(image, title) {
        if (!image?.card) return '<span class="artwork"></span>';
        return `<button type="button" class="open-art" aria-label="Enlarge ${Fmt.escape(title)}">
                    ${HtmlPresets.artwork(image, true)}
                    <span class="expand-art">${Icons.svg('expand')}</span>
                </button>`;
    }

    static overview(details) {
        const {song, source, current, titles, identifiers, appearance} = details;
        const title = song?.title ?? source.title;
        const artist = song?.artist ?? Catalog.credits(source.artists);
        const alternate = song ? titles.filter(item => item.text !== title).map(item =>
            `<span title="${this.languages[item.language]}">${Fmt.escape(item.text)}</span>`).join(' · ') : '';
        const facts = song ? [
            ['BPM', Fmt.bpm(song)], ['Category', song.category],
            ['Game ID', identifiers.join(', ')], ['Debut', this.releaseName(details.releases.get(song.introduced))],
        ] : [];
        const jumps = song?.charts.map(chart => `<button type="button" data-jump="${chart.id}"
            title="${Fmt.escape(chart.stepmaker || 'Chart #' + chart.id)}">${HtmlPresets.rating(chart)}</button>`).join('');
        const note = appearance?.description;
        const latest = details.available[0];
        const unavailable = !song ? `<div class="unavailable">
                Unavailable in ${this.release(current)}.
                ${latest ? `<button type="button" data-patch="${latest.version.id}">View in ${this.release(latest)} ${Icons.svg('arrow')}</button>` : ''}
            </div>` : '';
        return `<div class="song-hero">
                    ${song ? `<div class="detail-cover">${this.preview(song, title)}</div>` : ''}
                    <div class="song-info">
                        <div class="song-kicker">${Fmt.escape(source.cut)} <span>·</span> Song #${source.id}</div>
                        <h1 id="song-title" tabindex="-1">${Fmt.escape(title)}</h1>
                        ${alternate ? `<div class="alternate-titles">${alternate}</div>` : ''}
                        <div class="detail-artist">${Fmt.escape(artist)}</div>
                        ${song ? `<dl class="song-facts">${facts.filter(([, value]) => value).map(([label, value]) =>
                            `<div><dt>${label}</dt><dd>${Fmt.escape(value)}</dd></div>`).join('')}</dl>` : ''}
                        ${jumps ? `<div class="chart-jumps" role="group" aria-label="Jump to chart">${jumps}</div>` : ''}
                        ${song?.labels.length ? `<div class="song-labels">${this.labels(song.labels)}</div>` : ''}
                        ${unavailable}
                    </div>
                </div>
                ${note ? `<div class="release-note">${Icons.svg('history')}<span>${Fmt.escape(note)}</span></div>` : ''}`;
    }

    static charts(details, all, matches) {
        const rows = details.charts.filter(row => all || row.active);
        const modes = new Set(rows.map(({chart}) => chart.mode));
        const filters = ['All', ...details.catalog.modes.map(mode => mode.code).filter(code => modes.has(code))];
        if (modes.has('?')) filters.push('?');
        return `<div class="chart-toolbar">
                    <div class="chart-modes" role="group" aria-label="Play modes">${filters.map(code =>
                        `<button type="button" data-mode="${Fmt.escape(code)}" title="${Fmt.escape(details.modes.get(code) ?? code)}"
                            aria-pressed="${code === 'All'}">${Fmt.escape(Fmt.mode(code))}</button>`).join('')}
                    </div>
                    <label class="picker chart-scope">
                        <select id="chart-scope" aria-label="Chart availability">
                            <option value="patch">This patch (${details.song?.charts.length ?? 0})</option>
                            <option value="all" ${all ? 'selected' : ''}>All versions (${details.charts.length})</option>
                        </select>${Icons.svg('chevron')}
                    </label>
                </div>
                ${rows.length ? `<div class="chart-table">
                    <div class="chart-heading"><span>Level</span><span>Stepmaker</span><span>First seen</span></div>
                    ${rows.map(row => this.chart(details, row, matches)).join('')}
                </div>` : `<div class="song-empty">${all ? 'No charts recorded.' : 'No charts in this patch.'}</div>`}`;
    }

    static chart(details, {chart, release, previous, active}, matches) {
        const isMatch = matches.has(chart.id);
        const changed = previous ? `<small class="old-rating">was ${Fmt.escape(Fmt.mode(previous.mode))}${Fmt.level(previous.level)}</small>` : '';
        const mode = details.modes.get(chart.mode) ?? 'Unknown';
        const debut = details.releases.get(chart.introduced);
        const status = release ? `Last seen: ${this.release(release)}` : 'Availability unknown';
        return `<div class="chart-item" data-chart="${chart.id}" data-mode="${Fmt.escape(chart.mode)}">
                    <button type="button" class="detail-chart${isMatch ? ' match' : ''}" aria-expanded="false"
                            aria-controls="chart-${chart.id}">
                        <span class="chart-level">${HtmlPresets.rating(chart)}<span><span class="mode-name">${Fmt.escape(mode)}</span>${changed}</span></span>
                        <span class="chart-author">${Fmt.escape(chart.stepmaker || 'Unknown')}</span>
                        <span class="chart-debut">${debut ? this.release(debut) : 'Unknown'}</span>
                        <span class="chart-labels">${active ? '' : `<small>${status}</small>`}${this.labels(chart.labels)}</span>
                        ${Icons.svg('chevron')}
                    </button>
                    <div class="chart-detail" id="chart-${chart.id}" hidden></div>
                </div>`;
    }

    static chartDetail(details, row) {
        const {record, active, release} = row;
        const history = details.history(record);
        return `<div class="chart-detail-head"><strong>Chart #${record.id} · All versions</strong>
                    ${active || !release ? '' : `<button type="button" data-patch="${release.version.id}">View in ${this.release(release)} ${Icons.svg('arrow')}</button>`}
                </div>${history.length ? this.timeline(details, history) : '<p class="tab-caption">No history recorded.</p>'}`;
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
        const groups = details.history();
        const types = new Set(groups.flatMap(group => group.events.map(event => event.type)));
        return `<div class="history-toolbar">
                    <p class="tab-caption">Song history · All versions</p>
                    <label class="picker">
                        <select id="event-type" aria-label="History type">
                            <option value="">All events</option>
                            ${HtmlPresets.options([...types].sort(), type => type, type => type === 'Appearance' ? 'Availability' : type)}
                        </select>${Icons.svg('chevron')}
                    </label>
                </div>${this.timeline(details, groups)}`;
    }

    static timeline(details, groups) {
        return `<div class="timeline">${groups.map(({release, events}) => `
            <div class="timeline-entry">
                <button type="button" data-patch="${release.version.id}" aria-current="${release === details.current}">
                    ${this.release(release)} ${Icons.svg('arrow')}
                </button>
                <div>${events.map(event => this.event(event)).join('')}</div>
            </div>`).join('')}</div>`;
    }

    static availability({operation, isChart, withSong, songRemains, unlocked, gap, description}) {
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
                title = unlocked ? 'Unlock requirement lifted' : `${subject} exists`;
                break;
            default:
                icon = 'history';
                title = operation === 'UPDATE' ? `${subject} updated` : operation;
        }
        const muted = operation === 'EXISTS' && !unlocked;
        return `<div class="history-event${muted ? ' muted' : ''}" data-type="Appearance" data-operation="${Fmt.escape(operation)}">
                    ${Icons.svg(icon)}
                    <div>
                        <strong>${Fmt.escape(title)}</strong>
                        ${context ? `<span>${Fmt.escape(context)}</span>` : ''}
                        ${description ? `<p>${Fmt.escape(description)}</p>` : ''}
                    </div>
                </div>`;
    }

    static event({type, row, card}) {
        const operation = this.operations[row.operation] ?? row.operation;
        const prefix = operation && row.operation !== 'INSERT' ? `${Fmt.escape(operation)} · ` : '';
        let value;
        switch (type) {
            case 'Appearance': return this.availability(row);
            case 'Rating':
                value = HtmlPresets.rating(row);
                if (row.previous) value = `${HtmlPresets.rating(row.previous)}${Icons.svg('arrow')}${value}`;
                break;
            case 'Title': value = `${this.languages[row.language]} · ${Fmt.escape(row.text)}`; break;
            case 'BPM': value = Fmt.bpm({bpmMin: row.min, bpmMax: row.max}); break;
            case 'Category': value = Fmt.escape(row.name); break;
            case 'Game ID': value = prefix + Fmt.escape(row.name); break;
            case 'Label':
                value = Fmt.escape(row.name);
                value = row.operation === 'DELETE' ? `<del>${value}</del>` : prefix + value;
                break;
            case 'Artwork':
                value = `<button type="button" class="open-art">${HtmlPresets.artwork({card: card.file})}
                    ${prefix}${Fmt.escape(card.file)}</button>`;
                break;
        }
        const label = type === 'Rating' && row.previous ? 'Rerate' : type;
        return `<div class="history-event" data-type="${type}">
                    <span>${label}</span><div>${value}${row.description ? `<p>${Fmt.escape(row.description)}</p>` : ''}</div>
                </div>`;
    }

    static artwork(details) {
        const items = [];
        for (const card of details.source.cards) {
            const add = (name, image) => {
                const current = details.song && HtmlPresets.artworkUrl(details.song, true) === HtmlPresets.artworkUrl(image, true);
                items.push(`<figure>${this.preview(image, name)}
                    <figcaption>${Fmt.escape(name)}${current ? '<span>Selected</span>' : ''}</figcaption>
                    <small>${Fmt.escape(card.file)}</small></figure>`);
            };
            const variants = new Set((card.covers ?? []).map(cover => cover.mixId));
            for (const id of variants) {
                add(details.mixes.get(id).name, {card: card.file, hasLarge: true, coverMixId: id});
            }
            if (card.hasLarge) add('Original', {card: card.file, hasLarge: true});
            add('Thumbnail', {card: card.file});
        }
        return items.length ? `<div class="artwork-grid">${items.join('')}</div>` : '<div class="song-empty">No artwork recorded.</div>';
    }
}
