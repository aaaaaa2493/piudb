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
        this.tabs = new SongTabs(catalog, tab => this.switchTab(tab));
        this.songPage = new SongPage(catalog, version => this.setPickers(version),
            (id, title) => this.tabs.update(id, title));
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
        window.addEventListener('pagehide', () => this.rememberTab());
        this.bindNavigation();
        byId('sort').addEventListener('change', () => this.update());
        const switcher = byId('result-type');
        for (const button of switcher.children) {
            button.addEventListener('click', () => {
                if (this.section === button.dataset.section) return;
                this.section = button.dataset.section;
                for (const option of switcher.children) option.setAttribute('aria-pressed', String(option === button));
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

    bindNavigation() {
        const onLink = (id, navigate) => {
            byId(id).addEventListener('click', event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                navigate();
            });
        };
        onLink('back-library', () => this.back());
        onLink('nav-search', () => {
            if (!this.songPage.active) {
                this.filters.query.focus();
                return;
            }
            history.pushState(null, '', '/');
            this.route();
        });
    }

    openSong({song, chart, charts}) {
        const matches = charts.length < song.charts.length ? charts.map(item => item.id) : [];
        const tab = this.tabs.items.get(song.id);
        const params = new URLSearchParams(tab?.query);
        const reuse = tab && !chart && Number(params.get('patch')) === this.version.id;
        const url = reuse ? `/songs/${song.id}${tab.query}` : Fmt.songUrl(song.id, this.version.id, chart?.id);
        this.visitSong(url, {patch: this.version.id, matches});
    }

    switchTab(tab) {
        if (!tab) {
            history.replaceState(null, '', '/');
            this.route();
            return;
        }
        this.visitSong(`/songs/${tab.id}${tab.query}`, {patch: tab.patch, matches: tab.matches});
    }

    visitSong(url, state) {
        if (this.songPage.active) {
            // Switching songs keeps Back to results one step away.
            history.replaceState({...state, fromLibrary: history.state?.fromLibrary}, '', url);
        } else {
            this.libraryScroll = window.scrollY;
            this.returnFocus = document.activeElement;
            history.pushState({...state, fromLibrary: true}, '', url);
        }
        this.route();
    }

    rememberTab() {
        if (this.songPage.active) this.tabs.remember(this.songPage.viewState());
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
        this.rememberTab();
        const song = location.pathname.match(/^\/songs\/(\d+)$/);
        if (song) {
            const id = Number(song[1]);
            const tab = this.tabs.items.get(id);
            byId('library').hidden = true;
            this.songPage.open(id, this.version, tab?.query === location.search ? tab.view : null);
            if (!this.songPage.details) this.tabs.activate(null);
        } else {
            this.songPage.close();
            this.tabs.activate(null);
            byId('library').hidden = false;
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
