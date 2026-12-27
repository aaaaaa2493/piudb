"use strict";

class SearchResults {
    static BATCH_SIZE = 36;
    container = byId('results');
    matches = [];
    view = 'grid';
    displayed = 0;

    constructor(open) {
        this.container.addEventListener('click', event => {
            const card = event.target.closest('[data-result]');
            if (!card || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            open(this.matches[card.dataset.result]);
        });
        byId('random').addEventListener('click', () => open(this.matches[Math.floor(Math.random() * this.matches.length)]));
        byId('more').addEventListener('click', () => this.appendBatch());
        byId('views').addEventListener('click', event => {
            const button = event.target.closest('[data-view]');
            if (!button || button.dataset.view === this.view) return;
            this.view = button.dataset.view;
            for (const view of byId('views').children) {
                view.setAttribute('aria-pressed', String(view === button));
            }
            this.render();
        });
    }

    show(matches, section, version) {
        this.matches = matches;
        this.section = section;
        this.version = version;
        const isSongs = section === 'songs';
        const songs = isSongs ? matches.length : new Set(matches.map(item => item.song.id)).size;
        const charts = isSongs ? matches.reduce((count, item) => count + item.charts.length, 0) : matches.length;
        const songCount = `${Fmt.number.format(songs)} ${songs === 1 ? 'song' : 'songs'}`;
        const chartCount = `${Fmt.number.format(charts)} ${charts === 1 ? 'chart' : 'charts'}`;
        byId('counts').textContent = isSongs ? `${songCount}  ·  ${chartCount}` : `${chartCount}  ·  ${songCount}`;
        byId('heading').textContent = isSongs ? 'Song library' : 'Chart library';
        byId('random').disabled = !matches.length;
        byId('random').querySelector('span').textContent = isSongs ? 'Random song' : 'Random chart';
        byId('views').hidden = !isSongs;
        byId('show-results').textContent = `Show ${isSongs ? songCount : chartCount}`;
        this.render();
    }

    render() {
        this.displayed = 0;
        this.container.className = this.section === 'songs' ? this.view : 'list charts';
        this.container.innerHTML = this.matches.length ? '' : HtmlPresets.emptyResults();
        this.appendBatch();
    }

    appendBatch() {
        const end = Math.min(this.displayed + SearchResults.BATCH_SIZE, this.matches.length);
        let html = '';
        while (this.displayed < end) {
            const i = this.displayed++;
            html += this.container.classList.contains('grid')
                ? HtmlPresets.songCard(this.matches[i], i, this.version.id)
                : HtmlPresets.resultRow(this.matches[i], i, this.version.id);
        }
        this.container.insertAdjacentHTML('beforeend', html);
        byId('more').hidden = end === this.matches.length;
    }
}
