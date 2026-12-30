"use strict";

class PatchPage {
    root = byId('patch-page');
    title = byId('patch-title');
    query = byId('patch-query');
    type = byId('patch-type');
    list = byId('patch-list');
    empty = byId('patch-empty');
    scroll = 0;

    constructor(catalog, visit, onChange) {
        this.catalog = catalog;
        this.onChange = onChange;
        this.query.addEventListener('input', () => this.render());
        this.type.addEventListener('change', () => this.render());
        this.list.addEventListener('click', event => {
            const link = event.target.closest('a');
            if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            visit(link.href, Number(link.dataset.patch));
        });
    }

    get active() {
        return !this.root.hidden;
    }

    close() {
        if (!this.active) return;
        this.scroll = window.scrollY;
        this.root.hidden = true;
    }

    open(release, restore = false) {
        this.root.hidden = false;
        this.title.textContent = release ? SongPresets.releaseName(release) : 'Patch not found';
        document.title = `${this.title.textContent} · Patch changes · PIUDB`;
        this.title.focus({preventScroll: true});
        if (restore && release && this.url === location.pathname + location.search) {
            window.scrollTo(0, this.scroll);
            return;
        }
        window.scrollTo(0, 0);
        this.changes = release ? new PatchChanges(this.catalog, release) : null;
        const params = new URLSearchParams(location.search);
        this.query.value = params.get('q') ?? '';
        this.type.innerHTML = (this.changes?.filterGroups() ?? [])
            .map(group => HtmlPresets.options(group, filter => filter.value, filter => filter.label)).join('<hr>');
        this.type.value = params.get('type') ?? '';
        if (this.type.selectedIndex < 0) this.type.selectedIndex = 0;
        byId('patch-filters').hidden = !this.changes?.items.length;
        this.render();
    }

    render() {
        const items = this.changes?.find(this.query.value, this.type.value) ?? [];
        byId('patch-counts').textContent = this.changes ? PatchPresets.counts(items) : '';
        this.list.innerHTML = items.map(item => PatchPresets.entry(item, this.catalog, this.changes.release.version)).join('');
        this.empty.hidden = !!items.length;
        this.empty.textContent = !this.changes ? 'Choose another patch above.'
            : this.changes.items.length ? 'No changes match these filters.' : 'No changes recorded for this patch.';
        const url = new URL(location.pathname, location.origin);
        if (this.query.value) url.searchParams.set('q', this.query.value);
        if (this.type.value) url.searchParams.set('type', this.type.value);
        this.url = url.pathname + url.search;
        this.onChange(url);
    }
}
