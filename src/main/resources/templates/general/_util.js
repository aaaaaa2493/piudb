"use strict";

const byId = id => document.getElementById(id);

function animateChange(element) {
    if (!matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    element.animate?.([{opacity: .4, transform: 'translateY(4px)'}, {opacity: 1, transform: 'none'}],
        {duration: 180, easing: 'ease-out'});
}

class Fmt {
    static number = new Intl.NumberFormat('en', {maximumFractionDigits: 2});

    static escape(value) {
        return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    static bpm(song) {
        if (!song.bpmMax) return '?';
        const max = this.number.format(song.bpmMax);
        return song.bpmMin === song.bpmMax ? max : `${this.number.format(song.bpmMin)}–${max}`;
    }

    static fileSize(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
        return `${this.number.format(bytes / (1024 * 1024))} MB`;
    }

    static level(level) {
        return level == null ? '??' : String(level);
    }

    static mode(code) {
        return code === 'HDB' ? 'H' : code;
    }

    static modeName(name) {
        return name.replace(' Performance', ' Perf.');
    }

    static patch(version) {
        return version.name === 'default' ? 'Original' : version.name.replace(/\.0$/, '');
    }

    static songUrl(id, chart) {
        return `/songs/${id}` + (chart ? `?chart=${chart}` : '');
    }
}

class HtmlPresets {
    static options(items, value, label) {
        return items.map(item =>
            `<option value="${Fmt.escape(value(item))}">${Fmt.escape(label(item))}</option>`
        ).join('');
    }

    static checkbox(name, value, count) {
        const label = Fmt.escape(value);
        return `<div class="check-row">
                    <label class="check">
                        <input type="checkbox" name="${name}" value="${label}">
                        <span>${label}</span><small>${count}</small>
                    </label>
                    <button type="button" class="exclude" aria-label="Exclude ${label}" title="Exclude ${label}"
                            aria-pressed="false">${Icons.svg('removed')}</button>
                </div>`;
    }

    static chip(index, label, excluded) {
        const text = Fmt.escape(label);
        return `<button type="button" class="chip${excluded ? ' excluded' : ''}" data-remove="${index}"
                        aria-label="Remove ${excluded ? 'exclusion: ' : ''}${text}">
                    ${excluded ? '− ' : ''}${text}${Icons.svg('close')}
                </button>`;
    }

    static artworkUrl(image, large, avif = false) {
        const folder = (avif ? 'avif_' : '') + (large ? 'card_big' : 'card');
        const mix = image.mixId != null ? `${image.mixId}/` : '';
        const series = image.series ? `${image.series}/` : '';
        const file = avif ? image.file.replace(/\.png$/, '.avif') : image.file;
        return `/img/${folder}/${mix}${series}${encodeURIComponent(file)}`;
    }

    static artwork(image, large = false) {
        if (!image) return '<span class="artwork"></span>';
        const source = (large ? image.avif?.large : image.avif?.thumbnail)
            ? `<source type="image/avif" srcset="${this.artworkUrl(image, large, true)}">`
            : '';
        return `<picture class="artwork">${source}
                    <img src="${this.artworkUrl(image, large)}" alt="" ${large ? '' : 'loading="lazy"'}>
                </picture>`;
    }

    static rating(chart) {
        return `<span class="rating" data-mode="${Fmt.escape(chart.mode)}">${Fmt.escape(Fmt.mode(chart.mode))}${Fmt.level(chart.level)}</span>`;
    }

    static ratings(charts) {
        return `<span class="ratings">${charts.map(chart => this.rating(chart)).join('')}</span>`;
    }

    static chartInfo(chart) {
        return `<span class="chart-info">${this.rating(chart)}<span>${Fmt.escape(chart.stepmaker)}</span></span>`;
    }

    static otherMix(item) {
        const mix = item.other && item.lastSeen?.mix.name;
        const label = mix ? `Last seen in ${mix}` : 'Matching charts in other versions';
        return `<small class="other-mix" title="${Fmt.escape(label)}" aria-label="${Fmt.escape(label)}">
                    ${Icons.svg('layers')}<span>${Fmt.escape(mix || 'Other versions')}</span>
                </small>`;
    }

    static newSongBadge(song, patch) {
        return song.introduced === patch ? '<small class="new-song" title="New song in this patch">New</small>' : '';
    }

    static cover(song, badge = '') {
        const cut = song.cut === 'Arcade' ? '' : Fmt.escape(song.cut);
        const labels = badge || cut ? `<span class="cover-labels">
                    ${badge}
                    ${cut ? `<small class="cut" title="Cut: ${cut}">${cut}</small>` : ''}
                </span>` : '';
        return `<span class="cover">${this.artwork(song.artwork)}${labels}</span>`;
    }

    static songInfo(song, extra = '') {
        return `<span class="track">
                    <strong title="${Fmt.escape(song.title)}">${Fmt.escape(song.title)}</strong>
                    <span class="artist" title="${Fmt.escape(song.artist)}">${Fmt.escape(song.artist)}</span>
                    ${extra}
                </span>`;
    }

    static bpm(song) {
        return `<span class="bpm" title="BPM">${Icons.svg('pulse')}${Fmt.bpm(song)}</span>`;
    }

    static songCard({song, charts, other}, index, patch) {
        const badge = other ? this.otherMix(song) : this.newSongBadge(song, patch);
        return `<a class="song-card${other ? ' other' : ''}" data-result="${index}" href="${Fmt.songUrl(song.id)}">
                    ${this.cover(song, badge)}
                    ${this.songInfo(song, this.bpm(song))}
                    ${this.ratings(charts)}
                </a>`;
    }

    static resultRow({song, charts, chart, other}, index, patch) {
        const details = chart ? this.chartInfo(chart) : this.ratings(charts);
        const extra = other ? this.otherMix(chart ?? song) : '';
        const badge = other ? '' : this.newSongBadge(song, patch);
        return `<a class="result-row${other ? ' other' : ''}" data-result="${index}" href="${Fmt.songUrl(song.id, chart?.id)}">
                    ${this.cover(song, badge)}${this.songInfo(song, extra)}${details}${this.bpm(song)}
                </a>`;
    }

    static emptyResults() {
        return `<div class="empty">
                    ${Icons.svg('search')}
                    <h2>No matches found</h2>
                    <button class="secondary" type="reset" form="filter-form">Clear search and filters</button>
                </div>`;
    }
}
