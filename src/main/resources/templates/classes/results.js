"use strict";

class SearchResultGroup {
    static BATCH_SIZE = 36;
    matches = [];

    constructor(container, more, open) {
        this.container = container;
        this.more = more;
        this.container.addEventListener('click', event => {
            const card = event.target.closest('[data-result]');
            if (!card || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            open(this.matches[card.dataset.result]);
        });
        this.more.addEventListener('click', () => this.appendBatch());
    }

    reset(view, patch) {
        this.patch = patch;
        this.displayed = 0;
        this.container.className = view;
        this.container.replaceChildren();
        this.more.hidden = true;
    }

    appendBatch() {
        const end = Math.min(this.displayed + SearchResultGroup.BATCH_SIZE, this.matches.length);
        let html = '';
        while (this.displayed < end) {
            const i = this.displayed++;
            html += this.container.classList.contains('grid')
                ? HtmlPresets.songCard(this.matches[i], i, this.patch)
                : HtmlPresets.resultRow(this.matches[i], i, this.patch);
        }
        this.container.insertAdjacentHTML('beforeend', html);
        this.more.hidden = end === this.matches.length;
    }
}

class SearchResults {
    otherVersions = byId('other-versions');
    view = 'grid';

    constructor(open) {
        this.current = new SearchResultGroup(byId('results'), byId('more'), open);
        this.other = new SearchResultGroup(byId('other-results'), byId('more-other'), open);
        this.otherVersions.addEventListener('toggle', () => this.updateVisible());
        byId('random').addEventListener('click', () => open(this.matches[Math.floor(Math.random() * this.matches.length)]));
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

    show(matches, section, version, query) {
        const changed = this.section !== section || this.version !== version || this.query !== query;
        this.query = query;
        this.section = section;
        this.version = version;
        const isSongs = section === 'songs';
        this.current.matches = isSongs ? matches : matches.filter(item => !item.other);
        this.other.matches = isSongs ? [] : matches.filter(item => item.other);
        const count = this.other.matches.length;
        this.otherVersions.hidden = !count;
        byId('other-count').textContent = Fmt.number.format(count);
        const exactTitle = item => item.relevance === CatalogSearch.rank.exactTitle;
        const expand = count > 0 && (!this.current.matches.length ||
            (this.other.matches.some(exactTitle) && !this.current.matches.some(exactTitle)));
        if (changed || expand || !count) this.otherVersions.open = expand;
        byId('heading').textContent = isSongs ? 'Song library' : 'Chart library';
        byId('random').querySelector('span').textContent = isSongs ? 'Random song' : 'Random chart';
        byId('views').hidden = !isSongs;
        this.render();
    }

    render() {
        const view = this.section === 'songs' ? this.view : 'list charts';
        this.current.reset(view, this.version.id);
        this.other.reset(view, this.version.id);
        if (this.current.matches.length) this.current.appendBatch();
        else if (!this.other.matches.length) this.current.container.innerHTML = HtmlPresets.emptyResults();
        this.updateVisible();
    }

    updateVisible() {
        if (this.otherVersions.open && !this.other.displayed) this.other.appendBatch();
        const matches = this.otherVersions.open ? this.current.matches.concat(this.other.matches) : this.current.matches;
        this.matches = matches;
        const isSongs = this.section === 'songs';
        const songs = isSongs ? matches.length : new Set(matches.map(item => item.song.id)).size;
        const charts = isSongs ? matches.reduce((count, item) => count + item.charts.length, 0) : matches.length;
        const songCount = `${Fmt.number.format(songs)} ${songs === 1 ? 'song' : 'songs'}`;
        const chartCount = `${Fmt.number.format(charts)} ${charts === 1 ? 'chart' : 'charts'}`;
        byId('counts').textContent = isSongs ? `${songCount}  ·  ${chartCount}` : `${chartCount}  ·  ${songCount}`;
        byId('random').disabled = !matches.length;
        byId('show-results').textContent = `Show ${isSongs ? songCount : chartCount}`;
    }
}
