"use strict";

class Library {
    mixPicker = new SearchPicker(byId('mix'));
    patchPicker = new SearchPicker(byId('patch'));
    sortSelect = byId('sort');
    section = 'songs';
    results = new SearchResults(item => this.openSong(item));
    randomDialog = new SongDialog();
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
            document.title = 'Library unavailable · PIUDB';
            document.querySelector('.navbar').classList.add('error-header');
            loading.hidden = byId('library').hidden = byId('song-page').hidden = true;
            byId('catalog-error').hidden = false;
        }
    }

    constructor(catalog) {
        this.catalog = catalog;
        this.tabs = new SongTabs(catalog, tab => this.switchTab(tab));
        this.songPage = new SongPage(catalog, version => this.setPickers(version),
            (id, title) => this.tabs.update(id, title));
        this.mixPicker.select.innerHTML = HtmlPresets.options(catalog.mixes, mix => mix.id, mix => mix.name);
        let saved;
        try {
            saved = Number(localStorage.getItem('piudb.patch'));
        } catch { /* Storage is optional. */ }
        const initial = catalog.versions.find(version => version.id === saved) ?? catalog.versions[0];
        this.changePatch(initial, false);
        this.mixPicker.select.addEventListener('change', event => {
            this.changePatch(catalog.versionsFor(Number(event.target.value))[0]);
        });
        this.patchPicker.select.addEventListener('change', event => {
            this.changePatch(catalog.versions.find(version => version.id === Number(event.target.value)));
        });
        history.scrollRestoration = 'manual';
        window.addEventListener('popstate', () => {
            this.randomDialog.close();
            this.route();
        });
        window.addEventListener('pagehide', () => this.rememberTab());
        this.bindNavigation();
        this.sortSelect.addEventListener('change', () => this.update());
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
            const image = event.target;
            if (!image.matches?.('.artwork img')) return;
            // A supported format can still fail to download or decode.
            const source = image.parentElement.querySelector('source');
            if (source && image.currentSrc !== image.src) {
                source.remove();
                return;
            }
            image.hidden = true;
            const preview = image.closest('.open-art');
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
        byId('random').addEventListener('click', () => {
            this.randomDialog.open(this.results.randomMatch(), this.catalog.releases.get(this.version.id));
        });
        onLink('random-link', () => {
            const match = this.randomDialog.match;
            this.randomDialog.close();
            this.openSong(match);
        });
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

    openSong({song, chart, charts, other}) {
        const available = other ? song.charts : song.charts.filter(item => !item.other);
        const matches = charts.length < available.length ? charts.map(item => item.id) : [];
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
        this.mixPicker.select.value = version.mixId;
        this.mixPicker.sync();
        const patches = this.catalog.versionsFor(version.mixId);
        this.patchPicker.select.innerHTML = HtmlPresets.options(patches, patch => patch.id, Fmt.patch);
        this.patchPicker.select.value = version.id;
        this.patchPicker.select.disabled = patches.length === 1;
        this.patchPicker.sync();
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
        this.patchSearch = new CatalogSearch(songs, this.version, this.catalog.versions);
        this.allSearch = null;
        this.update();
    }

    sortOrder(query) {
        const searching = !!query.trim();
        const relevance = this.sortSelect.querySelector('[value="relevance"]');
        if (searching && relevance.hidden) {
            this.browseSort = this.sortSelect.value;
            relevance.hidden = false;
            this.sortSelect.value = 'relevance';
        } else if (!searching && !relevance.hidden) {
            this.sortSelect.value = this.browseSort;
            relevance.hidden = true;
        }
        return this.sortSelect.value;
    }

    update() {
        const allVersions = this.filters.searchAllVersions;
        if (allVersions && !this.allSearch) this.allSearch = CatalogSearch.allVersions(this.catalog, this.version);
        const search = allVersions ? this.allSearch : this.patchSearch;
        if (this.search !== search) {
            this.search = search;
            this.filters.setOptions(search.songs, this.catalog.modes);
        }
        this.filters.showActive();
        const filters = this.filters.read();
        const matches = this.search.find(filters, this.section, this.sortOrder(filters.query));
        this.results.show(matches, this.section, this.version.id);
    }
}
