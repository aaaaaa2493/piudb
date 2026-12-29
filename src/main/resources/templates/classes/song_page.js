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
            if (event.target.closest('.history-filters')) this.filterHistory();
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
            mode: this.content.querySelector('.chart-modes [aria-pressed=true]')?.dataset.mode,
            eventType: byId('event-type')?.value,
            eventBranch: byId('event-branch')?.value,
        };
    }

    restoreView(view) {
        if (view.mode && view.mode !== 'All') {
            const options = this.content.querySelectorAll('.chart-modes button');
            const option = [...options].find(button => button.dataset.mode === view.mode);
            if (option) this.filterMode(option);
        }
        if (this.tab === 'history') {
            const restore = (id, value) => {
                const select = byId(id);
                if (value && [...select.options].some(option => option.value === value)) select.value = value;
            };
            restore('event-type', view.eventType);
            restore('event-branch', view.eventBranch);
            this.filterHistory();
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
        this.select(requested?.version ?? preferred, params.get('tab'), Number(params.get('chart')));
        if (view) this.restoreView(view);
        byId('song-title').focus({preventScroll: true});
    }

    select(version, tab = 'charts', chartId = null) {
        const details = this.details;
        details.select(version);
        this.setPickers(version);
        document.title = `${details.song.title} · ${details.current.mix.name} · PIUDB`;
        this.overview.innerHTML = SongPresets.overview(details);
        byId('chart-count').textContent = details.activeCharts.length;
        const selected = details.charts.find(row => row.chart.id === chartId);
        window.scrollTo(0, 0);
        this.showTab(tab, selected);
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
            this.content.innerHTML = SongPresets.charts(this.details, matches);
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
            this.showTab('charts', this.details.charts.find(row => row.chart.id === Number(jump)));
            const chart = this.content.querySelector('.detail-chart[aria-expanded=true]');
            chart.focus({preventScroll: true});
            chart.scrollIntoView({block: 'start'});
        } else if (patch) {
            const chart = button.closest('[data-chart]');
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
            const picture = button.querySelector('picture');
            if (!picture || button.disabled) return;
            const preview = picture.cloneNode(true);
            preview.removeAttribute('class');
            const image = preview.querySelector('img');
            image.alt = `${this.details.source.title} artwork`;
            image.loading = 'eager';
            this.preview.querySelector('picture').replaceWith(preview);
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
        for (const group of this.content.querySelectorAll('.chart-group')) {
            group.hidden = !group.querySelector('.chart-item:not([hidden])');
        }
    }

    filterHistory() {
        const type = byId('event-type').value;
        const branch = byId('event-branch').value;
        for (const entry of this.content.querySelectorAll('.timeline-entry')) {
            for (const event of entry.querySelectorAll('.history-event')) {
                const matches = type === 'Song' ? event.dataset.type !== 'Charts' : event.dataset.type === type;
                event.hidden = !!type && !matches;
            }
            entry.hidden = (branch && entry.dataset.branch !== branch) || !entry.querySelector('.history-event:not([hidden])');
        }
        byId('history-empty').hidden = !!this.content.querySelector('.timeline-entry:not([hidden])');
    }

    updateUrl() {
        for (const jump of this.overview.querySelectorAll('[data-jump]')) {
            jump.setAttribute('aria-pressed', String(Number(jump.dataset.jump) === this.chartId));
        }
        const url = new URL(Fmt.songUrl(this.details.source.id, this.details.current.version.id, this.chartId), location.origin);
        if (this.tab !== 'charts') url.searchParams.set('tab', this.tab);
        history.replaceState(history.state, '', url);
        this.onChange(this.details.source.id, this.details.song.title);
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
