"use strict";

const byId = id => document.getElementById(id);

class Fmt {
    static number = new Intl.NumberFormat('en', {maximumFractionDigits: 2});

    static escape(value) {
        return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
    }

    static bpm(song) {
        if (!song.bpmMax) return '?';
        const max = this.number.format(song.bpmMax);
        return song.bpmMin === song.bpmMax ? max : `${this.number.format(song.bpmMin)}–${max}`;
    }

    static level(level) {
        return level == null ? '??' : String(level).padStart(2, '0');
    }

    static mode(code) {
        return code === 'HDB' ? 'H' : code;
    }

    static patch(version) {
        return version.name === 'default' ? 'Original' : version.name;
    }
}

class HtmlPresets {
    static options(items, value, label) {
        return items.map(item =>
            `<option value="${Fmt.escape(value(item))}">${Fmt.escape(label(item))}</option>`
        ).join('');
    }

    static checkbox(name, value, content, style = 'check') {
        return `<label class="${style}">
                    <input type="checkbox" name="${name}" value="${Fmt.escape(value)}">
                    ${content}
                </label>`;
    }

    static chip(index, label) {
        return `<button type="button" class="chip" data-remove="${index}" aria-label="Remove ${Fmt.escape(label)}">
                    ${Fmt.escape(label)}${Icons.svg('close')}
                </button>`;
    }

    static artwork(song, large = false) {
        let path = 'card';
        if (large && song.hasLarge) {
            path = song.coverMixId == null ? 'card_big' : `card_big/${song.coverMixId}`;
        }
        const image = song.card
            ? `<img src="/img/${path}/${encodeURIComponent(song.card)}" alt="" ${large ? '' : 'loading="lazy"'}>`
            : '';
        return `<span class="artwork">${image}</span>`;
    }

    static rating(chart) {
        return `<span class="rating" data-mode="${Fmt.escape(chart.mode)}">
                    <span>${Fmt.escape(Fmt.mode(chart.mode))}</span>${Fmt.level(chart.level)}
                </span>`;
    }

    static ratings(charts) {
        return `<span class="ratings">${charts.map(chart => this.rating(chart)).join('')}</span>`;
    }

    static songInfo(song) {
        return `<span class="track">
                    <strong title="${Fmt.escape(song.title)}">${Fmt.escape(song.title)}</strong>
                    <span title="${Fmt.escape(song.artist)}">${Fmt.escape(song.artist)}</span>
                </span>`;
    }

    static bpm(song) {
        return `<span class="bpm">${Icons.svg('pulse')}${Fmt.bpm(song)} BPM</span>`;
    }

    static songCard({song, charts}, index) {
        return `<button type="button" class="song-card" data-result="${index}">
                    <span class="cover">${this.artwork(song)}${this.bpm(song)}</span>
                    ${this.songInfo(song)}
                    ${this.ratings(charts)}
                </button>`;
    }

    static resultRow({song, charts, chart}, index) {
        const details = chart
            ? `<span class="chart-info">${this.rating(chart)}<span>${Fmt.escape(chart.stepmaker || 'Unknown')}</span></span>`
            : this.ratings(charts);
        return `<button type="button" class="result-row" data-result="${index}">
                    ${this.artwork(song)}${this.songInfo(song)}${details}${this.bpm(song)}
                </button>`;
    }

    static emptyResults() {
        return `<div class="empty">
                    ${Icons.svg('search')}
                    <h2>No matches in this patch</h2>
                    <button class="secondary" type="reset" form="filter-form">Clear search and filters</button>
                </div>`;
    }

    static loadError() {
        return `<div class="empty">
                    <h2>Couldn’t load the song database</h2>
                    <button type="button" class="secondary" id="retry">Try again</button>
                </div>`;
    }
}
