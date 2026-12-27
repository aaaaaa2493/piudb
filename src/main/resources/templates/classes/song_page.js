"use strict";

class SongPage {
    root = byId('song-page');
    overview = byId('song-overview');
    tabs = byId('song-tabs');
    content = byId('song-content');
    preview = byId('art-preview');

    constructor(catalog, setPickers, onChange) {
        this.catalog = catalog;
        this.setPickers = setPickers;
        this.onChange = onChange;
        this.root.addEventListener('click', event => this.handleClick(event));
        this.content.addEventListener('change', event => {
            if (event.target.id === 'chart-scope') {
                this.allCharts = event.target.value === 'all';
                this.showTab('charts');
                byId('chart-scope').focus({preventScroll: true});
            }
            if (event.target.id === 'event-type') this.filterHistory(event.target.value);
        });
        this.preview.addEventListener('click', event => {
            if (event.target === this.preview) this.preview.close();
        });
        byId('share-song').addEventListener('click', () => this.copyLink());
    }

    get active() {
        return !this.root.hidden;
    }

    close() {
        if (!this.active) return;
        this.preview.close();
        this.root.hidden = true;
    }

    viewState() {
        return {
            scroll: window.scrollY,
            allCharts: this.allCharts,
            mode: this.content.querySelector('.chart-modes [aria-pressed=true]')?.dataset.mode,
            eventType: byId('event-type')?.value,
        };
    }

    restoreView(view) {
        if (view.mode && view.mode !== 'All') {
            const options = this.content.querySelectorAll('.chart-modes button');
            const option = [...options].find(button => button.dataset.mode === view.mode);
            if (option) this.filterMode(option);
        }
        const events = byId('event-type');
        if (view.eventType && events && [...events.options].some(option => option.value === view.eventType)) {
            events.value = view.eventType;
            this.filterHistory(view.eventType);
        }
        window.scrollTo(0, view.scroll);
    }

    open(id, preferred, view) {
        this.root.hidden = false;
        const source = this.catalog.song(id);
        this.tabs.hidden = !source;
        byId('share-song').hidden = !source;
        if (!source) {
            this.details = null;
            document.title = 'Song not found · PIUDB';
            this.overview.innerHTML = '<div class="empty"><h1 id="song-title">Song not found</h1>This song is not in the current database.</div>';
            this.content.replaceChildren();
            return;
        }
        this.details = new SongDetails(this.catalog, source);
        const params = new URLSearchParams(location.search);
        const requested = this.details.releases.get(Number(params.get('patch')));
        const fallback = this.details.available.find(item => item.version === preferred) ?? this.details.available[0];
        this.allCharts = view?.allCharts ?? (params.get('scope') === 'all');
        this.select((requested ?? fallback)?.version ?? preferred, params.get('tab'), Number(params.get('chart')));
        if (view) this.restoreView(view);
        byId('song-title').focus({preventScroll: true});
    }

    select(version, tab = 'charts', chartId = null) {
        const details = this.details;
        details.select(version);
        this.setPickers(version);
        const title = details.song?.title ?? details.source.title;
        document.title = `${title} · ${details.current.mix.name} · PIUDB`;
        this.overview.innerHTML = SongPresets.overview(details);
        byId('chart-count').textContent = details.song?.charts.length ?? 0;
        const selected = details.charts.find(row => row.chart.id === chartId);
        if (selected && !selected.active) this.allCharts = true;
        window.scrollTo(0, 0);
        const unavailable = !details.song && !this.allCharts && (!tab || tab === 'charts');
        this.showTab(unavailable ? 'versions' : tab, selected);
    }

    showTab(tab, selected) {
        this.tab = ['versions', 'history', 'artwork'].includes(tab) ? tab : 'charts';
        for (const button of this.tabs.children) {
            button.setAttribute('aria-pressed', String(button.dataset.tab === this.tab));
        }
        this.chartId = null;
        if (this.tab === 'charts') {
            const state = history.state;
            const matches = new Set(state?.patch === this.details.current.version.id ? state.matches : []);
            this.content.innerHTML = SongPresets.charts(this.details, this.allCharts, matches);
            if (selected) {
                const button = this.content.querySelector(`[data-chart="${selected.chart.id}"] .detail-chart`);
                this.toggleChart(button);
                if (button.getBoundingClientRect().bottom > window.innerHeight * .7) {
                    button.scrollIntoView({block: 'center'});
                }
            }
        } else {
            this.content.innerHTML = SongPresets[this.tab](this.details);
        }
        this.updateUrl();
    }

    toggleChart(button) {
        const id = Number(button.closest('[data-chart]').dataset.chart);
        const open = this.content.querySelector('.detail-chart[aria-expanded=true]');
        if (open) {
            open.setAttribute('aria-expanded', 'false');
            open.nextElementSibling.hidden = true;
            this.chartId = null;
        }
        if (button !== open) {
            const row = this.details.charts.find(item => item.chart.id === id);
            button.setAttribute('aria-expanded', 'true');
            button.nextElementSibling.innerHTML = SongPresets.chartDetail(this.details, row);
            button.nextElementSibling.hidden = false;
            this.chartId = id;
        }
    }

    handleClick(event) {
        const button = event.target.closest('button');
        if (!button) return;
        const {tab, patch, mode, jump} = button.dataset;
        if (tab) {
            this.showTab(tab);
        } else if (jump) {
            this.allCharts = false;
            this.showTab('charts', this.details.charts.find(row => row.chart.id === Number(jump)));
            const chart = this.content.querySelector('.detail-chart[aria-expanded=true]');
            chart.focus({preventScroll: true});
            chart.scrollIntoView({block: 'start'});
        } else if (patch) {
            const chart = button.closest('[data-chart]');
            this.allCharts = false;
            this.select(this.details.releases.get(Number(patch)).version, 'charts', Number(chart?.dataset.chart));
        } else if (button.classList.contains('detail-chart')) {
            this.toggleChart(button);
            if (this.chartId && (button.getBoundingClientRect().top < 0 ||
                    button.getBoundingClientRect().bottom > window.innerHeight * .8)) {
                button.scrollIntoView({block: 'center'});
            }
            this.updateUrl();
        } else if (mode) {
            this.filterMode(button);
        } else if (button.classList.contains('open-art')) {
            const image = button.querySelector('img');
            if (!image || image.hidden) return;
            const preview = this.preview.querySelector('img');
            preview.alt = `${this.details.source.title} artwork`;
            preview.src = image.src;
            this.preview.showModal();
        }
    }

    filterMode(button) {
        const mode = button.dataset.mode;
        for (const option of button.parentElement.children) option.setAttribute('aria-pressed', String(button === option));
        for (const row of this.content.querySelectorAll('.chart-item')) {
            row.hidden = mode !== 'All' && row.dataset.mode !== mode;
            if (row.hidden && Number(row.dataset.chart) === this.chartId) {
                this.toggleChart(row.querySelector('.detail-chart'));
                this.updateUrl();
            }
        }
    }

    filterHistory(type) {
        for (const entry of this.content.querySelectorAll('.timeline-entry')) {
            for (const event of entry.querySelectorAll('.history-event')) {
                event.hidden = !!type && event.dataset.type !== type;
            }
            entry.hidden = !entry.querySelector('.history-event:not([hidden])');
        }
    }

    updateUrl() {
        for (const jump of this.overview.querySelectorAll('[data-jump]')) {
            jump.setAttribute('aria-pressed', String(Number(jump.dataset.jump) === this.chartId));
        }
        const url = new URL(Fmt.songUrl(this.details.source.id, this.details.current.version.id, this.chartId), location.origin);
        if (this.tab !== 'charts') url.searchParams.set('tab', this.tab);
        if (this.tab === 'charts' && this.allCharts) url.searchParams.set('scope', 'all');
        history.replaceState(history.state, '', url);
        this.onChange(this.details.source.id, this.details.song?.title ?? this.details.source.title);
        byId('share-url').hidden = true;
        byId('share-song').querySelector('span').textContent = 'Copy link';
    }

    async copyLink() {
        const label = byId('share-song').querySelector('span');
        try {
            await navigator.clipboard.writeText(location.href);
            label.textContent = 'Copied';
            clearTimeout(this.copyTimer);
            this.copyTimer = setTimeout(() => label.textContent = 'Copy link', 1800);
        } catch {
            const field = byId('share-url');
            field.value = location.href;
            field.hidden = false;
            field.select();
        }
    }
}
