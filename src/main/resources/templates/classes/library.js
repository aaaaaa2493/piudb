"use strict";

class Library {
    mixPicker = new SearchPicker(byId('mix'));
    patchPicker = new SearchPicker(byId('patch'));
    patchLink = byId('patch-changes');
    searchLink = byId('nav-search');
    detailView = new DetailView();
    sortSelect = byId('sort');
    sortPicker = new SearchPicker(this.sortSelect);
    section = 'songs';
    results = new SearchResults(item => this.openSong(item), () => this.updateUrl());
    randomDialog = new SongDialog();
    filters = new SearchFilters(changed => {
        // Capture the grid before the active filter chips add or remove a row.
        const previous = this.results.gridLayout();
        const typing = changed?.type === 'search' || changed?.type === 'number';
        this.update(null, {previous, reveal: previous ? !typing : changed?.name === 'mode'});
    });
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
            loading.hidden = byId('library').hidden = byId('details').hidden = true;
            byId('catalog-error').hidden = false;
        }
    }

    constructor(catalog) {
        this.catalog = catalog;
        let saved;
        try {
            saved = Number(localStorage.getItem('piudb.patch'));
        } catch { /* Storage is optional. */ }
        this.version = catalog.releases.get(saved)?.version ?? catalog.versions[0];
        this.tabs = new SongTabs(catalog, this.version, tab => this.switchTab(tab), () => this.writeUrl());
        this.songPage = new SongPage(catalog, version => this.setPickers(version), (id, title, url, versionId) => {
            this.tabs.update(id, title, url.search, versionId);
            this.writeUrl(url, versionId);
        });
        this.patchPage = new PatchPage(catalog, (url, versionId) => this.visitSong(url, {versionId}),
            url => this.writeUrl(url));
        this.mixPicker.select.innerHTML = HtmlPresets.options(catalog.mixes, mix => mix.id, mix => mix.name);
        if (history.state?.back?.startsWith('/?')) this.searchLink.href = history.state.back;
        this.mixPicker.select.addEventListener('change', event => {
            this.changePatch(catalog.versionsFor(Number(event.target.value))[0]);
        });
        this.patchPicker.select.addEventListener('change', event => {
            this.changePatch(catalog.versions.find(version => version.id === Number(event.target.value)));
        });
        history.scrollRestoration = 'manual';
        window.addEventListener('popstate', event => {
            this.randomDialog.close();
            this.filters.dialog.close();
            // Pasting a link that only changes the fragment does not reload the document.
            if (!event.state) this.tabs.loadPins(catalog, this.version);
            this.route(true);
        });
        window.addEventListener('pagehide', () => this.rememberTab());
        this.bindNavigation();
        this.sortSelect.addEventListener('change', () => this.update(null, {reveal: true}));
        for (const button of byId('result-type').children) {
            button.addEventListener('click', () => {
                if (this.section === button.dataset.section) return;
                this.setSection(button.dataset.section);
                this.update();
            });
        }
        document.addEventListener('keydown', event => {
            if (document.querySelector('dialog[open]')) return;
            if (event.key === 'Escape' && !this.detailView.root.hidden) {
                if (event.target === this.patchPage.query && this.patchPage.query.value) return;
                this.back();
                return;
            }
            if (event.key !== '/' || this.songPage.active || event.ctrlKey || event.metaKey || event.altKey
                || event.target.matches('input, select')) return;
            event.preventDefault();
            (this.patchPage.active ? this.patchPage.query : this.filters.query).focus();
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
        onLink('patch-changes', () => {
            if (this.patchPage.active) {
                window.scrollTo(0, 0);
                return;
            }
            this.rememberLibrary();
            history.pushState({back: location.pathname + location.search}, '', this.patchLink.href);
            this.route();
        });
        onLink('nav-search', () => {
            if (!this.songPage.active && !this.patchPage.active) {
                this.filters.query.focus();
                return;
            }
            history.pushState(null, '', this.searchLink.href);
            this.route();
        });
    }

    openSong({song, chart, charts, other}) {
        const available = other ? song.charts : song.charts.filter(item => !item.other);
        const matches = charts.length < available.length ? charts.map(item => item.id) : [];
        const tab = this.tabs.items.get(song.id);
        const reuse = !chart && tab?.versionId === this.version.id;
        const url = reuse ? Fmt.songUrl(song.id) + tab.query : Fmt.songUrl(song.id, chart?.id);
        this.visitSong(url, {versionId: this.version.id, patch: this.version.id, matches});
    }

    switchTab(tab) {
        if (!tab) {
            if (history.state?.back?.startsWith('/patches/')) {
                this.back();
                return;
            }
            history.replaceState(null, '', this.searchLink.href);
            this.route();
            return;
        }
        this.visitSong(Fmt.songUrl(tab.id) + tab.query, {versionId: tab.versionId, patch: tab.patch, matches: tab.matches});
    }

    rememberLibrary() {
        if (this.songPage.active || this.patchPage.active) return;
        this.libraryScroll = window.scrollY;
        this.returnFocus = document.activeElement;
    }

    visitSong(url, state) {
        if (this.songPage.active) {
            // Switching songs keeps the originating list one step away.
            history.replaceState({...state, back: history.state?.back}, '', url);
        } else {
            this.rememberLibrary();
            history.pushState({...state, back: location.pathname + location.search}, '', url);
        }
        this.route();
    }

    rememberTab() {
        if (this.songPage.active) this.tabs.remember(this.songPage.viewState());
    }

    back() {
        if (history.state?.back) {
            history.back();
        } else {
            history.replaceState(null, '', this.searchLink.href);
            this.route();
        }
    }

    route(restore = false) {
        this.rememberTab();
        this.detailView.preview.close();
        const song = location.pathname.match(/^\/songs\/(\d+)$/);
        const patch = location.pathname.match(/^\/patches\/(\d+)$/);
        if (!patch) this.patchPage.close();
        this.songPage.root.hidden = !song;
        byId('library').hidden = !!(song || patch);
        if (song || patch) this.detailView.show(history.state?.back, song?.[1]);
        else this.detailView.root.hidden = true;
        if (song) {
            const id = Number(song[1]);
            const tab = this.tabs.items.get(id);
            const version = this.catalog.releases.get(history.state?.versionId ?? tab?.versionId)?.version ?? this.version;
            const sameView = tab?.versionId === version.id && tab.query === location.search;
            this.songPage.open(id, version, sameView ? tab.view : null);
            if (!this.songPage.details) {
                this.tabs.activate(null);
                this.setPickers(this.version);
            }
        } else if (patch) {
            const release = this.catalog.releases.get(Number(patch[1]));
            this.tabs.activate(null, this.patchLink);
            this.setPickers(release?.version ?? this.version);
            this.patchPage.open(release, restore);
        } else {
            this.tabs.activate(null);
            document.title = this.libraryTitle;
            // Reuse the loaded batches and scroll position when returning to the same search.
            if (!this.search || this.searchLink.search !== location.search
                || (history.state?.versionId && history.state.versionId !== this.version.id)) this.restoreSearch();
            else this.setPickers(this.version);
            window.scrollTo(0, this.libraryScroll);
            this.returnFocus?.focus({preventScroll: true});
        }
        this.detailView.toolbar.hidden = !!song && !this.songPage.details;
        this.writeUrl();
    }

    setSection(section) {
        this.section = section === 'charts' ? 'charts' : 'songs';
        for (const button of byId('result-type').children) {
            button.setAttribute('aria-pressed', String(button.dataset.section === this.section));
        }
    }

    restoreSearch() {
        const params = new URLSearchParams(location.search);
        this.libraryScroll = 0;
        this.returnFocus = null;
        this.setSection(params.get('section'));
        this.results.setView(params.get('view'));
        this.filters.restore(params);
        const versionId = Number(params.get('patch')) || history.state?.versionId;
        const version = this.catalog.releases.get(versionId)?.version ?? this.version;
        this.changePatch(version, params);
    }

    updateUrl() {
        const params = new URLSearchParams();
        if (this.section !== 'songs') params.set('section', this.section);
        if (this.results.view !== 'grid') params.set('view', this.results.view);
        this.filters.writeParams(params);
        const defaultSort = this.filters.query.value.trim() ? 'relevance' : 'recent';
        if (this.sortSelect.value !== defaultSort) params.set('sort', this.sortSelect.value);
        this.searchLink.search = params.toString();
        this.writeUrl(new URL(this.searchLink.href), this.version.id);
    }

    writeUrl(url = new URL(location.href), versionId = history.state?.versionId) {
        // Keep current pins when navigating back to a page with an older fragment.
        url.hash = this.tabs.hash;
        this.searchLink.hash = this.tabs.hash;
        this.patchLink.hash = this.tabs.hash;
        this.detailView.back.hash = this.tabs.hash;
        if (!history.state || url.href !== location.href || history.state.versionId !== versionId) {
            history.replaceState({...history.state, versionId}, '', url);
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
        this.patchLink.href = `/patches/${version.id}`;
        this.patchLink.hidden = false;
    }

    changePatch(version, params) {
        if (this.patchPage.active) {
            this.setPickers(version);
            history.replaceState(history.state, '', this.patchLink.href);
            this.patchPage.open(this.catalog.releases.get(version.id));
            return;
        }
        if (this.songPage.active && this.songPage.details) {
            this.songPage.select(version, this.songPage.tab, this.songPage.chartId);
            return;
        }
        this.version = version;
        this.setPickers(version);
        if (!params) {
            try {
                localStorage.setItem('piudb.patch', this.version.id);
            } catch { /* Private browsing can disable persistence. */ }
        }
        this.patchSearch = new CatalogSearch(this.catalog, this.version);
        this.allSearch = null;
        this.update(params);
    }

    sortOrder(query, params) {
        const searching = !!query.trim();
        const relevance = this.sortSelect.querySelector('[value="relevance"]');
        if (params) {
            this.browseSort = 'recent';
            relevance.hidden = !searching;
            const sort = params.get('sort');
            const valid = [...this.sortSelect.options].some(option => !option.hidden && option.value === sort);
            this.sortSelect.value = valid ? sort : searching ? 'relevance' : 'recent';
        } else if (searching && relevance.hidden) {
            this.browseSort = this.sortSelect.value;
            relevance.hidden = false;
            this.sortSelect.value = 'relevance';
        } else if (!searching && !relevance.hidden) {
            this.sortSelect.value = this.browseSort;
            relevance.hidden = true;
        }
        this.sortPicker.sync();
        return this.sortSelect.value;
    }

    update(params, motion) {
        const allVersions = this.filters.searchAllVersions;
        if (allVersions && !this.allSearch) this.allSearch = CatalogSearch.allVersions(this.catalog, this.version);
        const search = allVersions ? this.allSearch : this.patchSearch;
        if (this.search !== search) {
            this.search = search;
            this.filters.setOptions(search.songs, this.catalog, params);
        }
        this.filters.showActive();
        const filters = this.filters.read();
        const matches = this.search.find(filters, this.section, this.sortOrder(filters.query, params));
        this.results.show(matches, this.section, this.version.id, motion);
        this.updateUrl();
    }
}
