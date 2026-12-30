"use strict";

class SongPage {
    root = byId('song-page');
    overview = byId('song-overview');
    tabs = byId('song-tabs');
    content = byId('song-content');

    constructor(catalog, setPickers, onChange) {
        this.catalog = catalog;
        this.setPickers = setPickers;
        this.onChange = onChange;
        this.root.addEventListener('click', event => this.handleClick(event));
        this.content.addEventListener('change', event => {
            if (event.target.closest('.history-filters')) this.filterHistory();
        });
    }

    get active() {
        return !this.root.hidden;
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
        this.tabs.hidden = this.content.hidden = !source;
        if (!source) {
            this.details = null;
            document.title = 'Song not found · PIUDB';
            this.overview.innerHTML = byId('missing-song').innerHTML;
            byId('song-title').focus();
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
        this.tabs.style.removeProperty('--line-from');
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
            if (this.tab === 'artwork') {
                for (const figure of this.content.querySelectorAll('.artwork-grid figure')) this.showArtworkSize(figure);
            }
        }
        this.updateUrl();
    }

    async showArtworkSize(figure) {
        // The PNG offered for download is the img's src, even when the preview uses AVIF.
        const url = figure.querySelector('img').src;
        const response = await fetch(url, {method: 'HEAD'}).catch(() => null);
        if (!response?.ok) return;
        const bytes = Number(response.headers.get('Content-Length'));
        if (bytes > 0) {
            const size = figure.querySelector('.file-size');
            size.textContent = `· ${Fmt.fileSize(bytes)}`;
            size.title = `${Fmt.number.format(bytes)} bytes`;
        }
    }

    toggleChart(button, fromClick = false) {
        const id = Number(button.closest('[data-chart]').dataset.chart);
        const open = this.content.querySelector('.detail-chart[aria-expanded=true]');
        if (open) {
            open.setAttribute('aria-expanded', 'false');
            const panel = open.nextElementSibling;
            // Switching charts must settle the old row before positioning the new one.
            panel.classList.toggle('expand', fromClick && open === button);
            panel.inert = true;
            panel.hidden = true;
            this.chartId = null;
        }
        if (button !== open) {
            const bounds = fromClick ? button.getBoundingClientRect() : null;
            const center = bounds && (bounds.top < 0 || bounds.bottom > window.innerHeight * .8);
            // Only skip expansion when the page needs the new height to center this row.
            const needsSpace = center &&
                document.documentElement.scrollHeight - window.scrollY - bounds.bottom < window.innerHeight / 2;
            const row = this.details.charts.find(item => item.chart.id === id);
            button.setAttribute('aria-expanded', 'true');
            const panel = button.nextElementSibling;
            panel.classList.toggle('expand', fromClick && !needsSpace);
            panel.innerHTML = SongPresets.chartDetail(this.details, row);
            panel.inert = false;
            panel.hidden = false;
            this.chartId = id;
            if (center) button.scrollIntoView({block: 'center'});
        }
    }

    handleClick(event) {
        const button = event.target.closest('button');
        if (!button) return;
        const {tab, patch, mode, jump} = button.dataset;
        if (tab || jump) {
            const previous = this.tabs.querySelector('[aria-pressed=true]');
            const next = tab ? button : this.tabs.querySelector('[data-tab=charts]');
            const offset = previous.offsetLeft - next.offsetLeft;
            const scale = previous.offsetWidth / next.offsetWidth;
            this.tabs.style.setProperty('--line-from', `translateX(${offset}px) scaleX(${scale})`);
        }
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
            this.toggleChart(button, true);
            this.updateUrl();
        } else if (mode && button.getAttribute('aria-pressed') !== 'true') {
            this.filterMode(button);
            for (const group of this.content.querySelectorAll('.chart-group:not([hidden])')) animateChange(group);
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
        const url = new URL(Fmt.songUrl(this.details.source.id, this.chartId), location.origin);
        if (this.tab !== 'charts') url.searchParams.set('tab', this.tab);
        this.onChange(this.details.source.id, this.details.song.title, url, this.details.current.version.id);
    }
}
