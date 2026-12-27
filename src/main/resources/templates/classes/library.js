"use strict";

class Library {
    mixSelect = byId('mix');
    patchSelect = byId('patch');
    section = 'songs';
    results = new SearchResults();
    filters = new SearchFilters(() => this.update());

    static async start() {
        const loading = byId('loading');
        try {
            const {data, offline} = await CatalogStore.load();
            byId('offline').hidden = !offline;
            new Library(new Catalog(data));
            loading.hidden = true;
            byId('library').hidden = false;
        } catch (error) {
            console.error(error);
            loading.innerHTML = HtmlPresets.loadError();
            byId('retry').onclick = () => location.reload();
        }
    }

    constructor(catalog) {
        this.catalog = catalog;
        this.mixSelect.innerHTML = HtmlPresets.options(catalog.mixes, mix => mix.id, mix => mix.name);
        this.mixSelect.disabled = false;
        let saved;
        try {
            saved = Number(localStorage.getItem('piudb.patch'));
        } catch { /* Storage is optional. */ }
        const initial = catalog.versions.find(version => version.id === saved) ?? catalog.versions[0];
        this.mixSelect.value = initial.mixId;
        this.changeMix(initial.id);
        this.mixSelect.addEventListener('change', () => this.changeMix());
        this.patchSelect.addEventListener('change', () => this.changePatch());
        byId('sort').addEventListener('change', () => this.update());
        for (const button of byId('sections').children) {
            button.disabled = false;
            button.addEventListener('click', () => {
                this.section = button.dataset.section;
                for (const tab of byId('sections').children) tab.setAttribute('aria-pressed', String(tab === button));
                this.update();
            });
        }
        document.addEventListener('keydown', event => {
            if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey
                || event.target.matches('input, select') || document.querySelector('dialog[open]')) return;
            event.preventDefault();
            byId('query').focus();
        });
        document.addEventListener('error', event => {
            if (event.target.matches?.('.artwork img')) event.target.hidden = true;
        }, true);
    }

    changeMix(patchId) {
        this.mix = this.catalog.mixes.find(mix => mix.id === Number(this.mixSelect.value));
        this.patches = this.catalog.versionsFor(this.mix.id);
        this.patchSelect.innerHTML = HtmlPresets.options(this.patches, patch => patch.id, Fmt.patch);
        this.patchSelect.disabled = this.patches.length === 1;
        if (patchId != null) this.patchSelect.value = patchId;
        this.changePatch(patchId == null);
    }

    changePatch(remember = true) {
        this.version = this.patches.find(patch => patch.id === Number(this.patchSelect.value));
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
        this.results.show(matches, this.section, this.version, this.mix);
    }
}
