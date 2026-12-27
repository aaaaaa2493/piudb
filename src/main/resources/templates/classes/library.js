"use strict";

class Library {
    mixSelect = byId('mix');
    patchSelect = byId('patch');
    section = 'songs';
    results = new SearchResults(item => this.openSong(item));
    filters = new SearchFilters(() => this.update());
    libraryTitle = document.title;
    libraryScroll = 0;

    static async start() {
        const loading = byId('loading');
        try {
            const {data, offline} = await CatalogStore.load();
            byId('offline').hidden = !offline;
            loading.hidden = true;
            new Library(new Catalog(data));
        } catch (error) {
            console.error(error);
            loading.hidden = false;
            loading.innerHTML = HtmlPresets.loadError();
            byId('retry').onclick = () => location.reload();
        }
    }

    constructor(catalog) {
        this.catalog = catalog;
        this.songPage = new SongPage(catalog, version => this.setPickers(version));
        this.mixSelect.innerHTML = HtmlPresets.options(catalog.mixes, mix => mix.id, mix => mix.name);
        this.mixSelect.disabled = false;
        let saved;
        try {
            saved = Number(localStorage.getItem('piudb.patch'));
        } catch { /* Storage is optional. */ }
        const initial = catalog.versions.find(version => version.id === saved) ?? catalog.versions[0];
        this.changePatch(initial, false);
        this.mixSelect.addEventListener('change', () => this.changePatch(catalog.versionsFor(Number(this.mixSelect.value))[0]));
        this.patchSelect.addEventListener('change', () => {
            this.changePatch(catalog.versions.find(version => version.id === Number(this.patchSelect.value)));
        });
        history.scrollRestoration = 'manual';
        window.addEventListener('popstate', () => this.route());
        byId('back-library').addEventListener('click', event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            this.back();
        });
        byId('sort').addEventListener('change', () => this.update());
        for (const button of byId('sections').children) {
            button.disabled = false;
            button.addEventListener('click', () => {
                if (this.songPage.active) this.back();
                if (this.section === button.dataset.section) return;
                this.section = button.dataset.section;
                for (const tab of byId('sections').children) tab.setAttribute('aria-pressed', String(tab === button));
                this.update();
            });
        }
        document.addEventListener('keydown', event => {
            if (this.songPage.active) {
                if (event.key === 'Escape' && !document.querySelector('dialog[open]')) this.back();
                return;
            }
            if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey
                || event.target.matches('input, select') || document.querySelector('dialog[open]')) return;
            event.preventDefault();
            byId('query').focus();
        });
        document.addEventListener('error', event => {
            if (!event.target.matches?.('.artwork img')) return;
            event.target.hidden = true;
            const preview = event.target.closest('.open-art');
            if (preview) {
                preview.disabled = true;
                preview.setAttribute('aria-label', 'Artwork unavailable');
            }
        }, true);
        this.route();
    }

    openSong({song, chart, charts}) {
        this.libraryScroll = window.scrollY;
        this.returnFocus = document.activeElement;
        const matches = charts.length < song.charts.length ? charts.map(item => item.id) : [];
        history.pushState({fromLibrary: true, patch: this.version.id, matches}, '',
            Fmt.songUrl(song.id, this.version.id, chart?.id));
        this.route();
    }

    back() {
        if (history.state?.fromLibrary) {
            history.back();
        } else {
            history.replaceState(null, '', '/');
            this.route();
        }
    }

    route() {
        const song = location.pathname.match(/^\/songs\/(\d+)$/);
        byId('library').hidden = !!song;
        if (song) {
            this.songPage.open(Number(song[1]), this.version, this.section);
        } else {
            this.songPage.close();
            document.title = this.libraryTitle;
            this.setPickers(this.version);
            window.scrollTo(0, this.libraryScroll);
            this.returnFocus?.focus({preventScroll: true});
        }
    }

    setPickers(version) {
        this.mixSelect.value = version.mixId;
        const patches = this.catalog.versionsFor(version.mixId);
        this.patchSelect.innerHTML = HtmlPresets.options(patches, patch => patch.id, Fmt.patch);
        this.patchSelect.value = version.id;
        this.patchSelect.disabled = patches.length === 1;
    }

    changePatch(version, remember = true) {
        if (this.songPage.active && this.songPage.details) {
            this.songPage.select(version, this.songPage.tab, this.songPage.chartId);
            return;
        }
        this.version = version;
        this.setPickers(version);
        if (remember) {
            try {
                localStorage.setItem('piudb.patch', this.version.id);
            } catch { /* Private browsing can disable persistence. */ }
        }
        const songs = this.catalog.songsAt(this.version.id);
        this.search = new CatalogSearch(songs, this.version, this.catalog.versions);
        this.filters.setOptions(songs, this.catalog.modes);
        this.update();
    }

    update() {
        this.filters.showActive();
        const matches = this.search.find(this.filters.read(), this.section, byId('sort').value);
        this.results.show(matches, this.section, this.version);
    }
}
