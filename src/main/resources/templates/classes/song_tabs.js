"use strict";

class SongTabs {
    static STORAGE = 'piudb.songTabs';
    bar = byId('open-songs');
    strip = byId('song-strip');
    left = byId('tabs-left');
    right = byId('tabs-right');
    pin = byId('pin-song');
    items = new Map();
    active = null;

    constructor(catalog, navigate) {
        this.navigate = navigate;
        this.strip.addEventListener('click', event => {
            const element = event.target.closest('[data-song]');
            if (!element) return;
            const id = Number(element.dataset.song);
            if (event.target.closest('button')) {
                this.close(id);
            } else if (event.target.closest('a') && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                event.preventDefault();
                if (id !== this.active) navigate(this.items.get(id));
            }
        });
        this.left.addEventListener('click', () => this.scroll(-1));
        this.right.addEventListener('click', () => this.scroll(1));
        this.strip.addEventListener('scroll', () => this.updateArrows());
        this.pin.addEventListener('click', () => {
            const item = this.items.get(this.active);
            item.pinned = !item.pinned;
            this.render(item);
            this.refreshPin();
            this.save();
        });
        if (window.ResizeObserver) new ResizeObserver(() => this.layout()).observe(this.bar);
        else window.addEventListener('resize', () => this.layout());
        this.restore(catalog);
    }

    restore(catalog) {
        try {
            const saved = JSON.parse(sessionStorage.getItem(SongTabs.STORAGE) ?? '[]');
            for (const item of saved) {
                const source = catalog.song(item.id);
                if (!source || !item.query?.startsWith('?') || this.items.has(item.id)) continue;
                item.pinned = item.pinned ?? false;
                item.title = item.title ?? source.title;
                this.items.set(item.id, item);
                this.render(item);
            }
        } catch { /* Storage is optional. */ }
        this.layout();
    }

    save() {
        try {
            sessionStorage.setItem(SongTabs.STORAGE, JSON.stringify([...this.items.values()]));
        } catch { /* Keep tabs in memory when session storage is disabled. */ }
    }

    remember(view) {
        const item = this.items.get(this.active);
        if (!item) return;
        item.view = view;
        this.save();
    }

    update(id, title) {
        const existing = this.items.get(id);
        if (!existing) {
            for (const tab of this.strip.querySelectorAll('.song-tab:not(.pinned)')) {
                this.items.delete(Number(tab.dataset.song));
                tab.remove();
            }
        }
        const item = {
            id, title, query: location.search, pinned: existing?.pinned ?? false,
            patch: history.state?.patch, matches: history.state?.matches,
        };
        this.items.set(id, item);
        this.render(item);
        this.activate(id);
        this.save();
    }

    render({id, title, query, pinned}) {
        let element = this.strip.querySelector(`[data-song="${id}"]`);
        if (!element) {
            this.strip.insertAdjacentHTML('beforeend', SongPresets.tab(id));
            element = this.strip.lastElementChild;
        }
        element.classList.toggle('pinned', pinned);
        const link = element.querySelector('a');
        link.href = `/songs/${id}${query}`;
        link.title = pinned ? `${title} (pinned)` : title;
        link.querySelector('span').textContent = title;
        element.querySelector('button').setAttribute('aria-label', `Close ${title}`);
    }

    refreshPin() {
        const item = this.items.get(this.active);
        this.pin.hidden = !item;
        if (!item) return;
        const {pinned} = item;
        this.pin.setAttribute('aria-pressed', String(pinned));
        this.pin.querySelector('span').textContent = pinned ? 'Pinned' : 'Pin tab';
        this.pin.title = pinned ? 'Unpin this tab' : 'Keep this tab open when you choose another song';
    }

    activate(id, fallback = byId('nav-search')) {
        this.active = id;
        this.refreshPin();
        const current = document.querySelector('.navbar [aria-current=page]');
        current?.removeAttribute('aria-current');
        current?.closest('.song-tab')?.classList.remove('active');
        const tab = this.strip.querySelector(`[data-song="${id}"]`);
        tab?.classList.add('active');
        (tab?.querySelector('a') ?? fallback).setAttribute('aria-current', 'page');
        this.layout();
    }

    close(id) {
        const element = this.strip.querySelector(`[data-song="${id}"]`);
        const neighbor = element.nextElementSibling ?? element.previousElementSibling;
        const focused = element.contains(document.activeElement);
        this.items.delete(id);
        element.remove();
        this.save();
        if (id === this.active) {
            this.navigate(neighbor ? this.items.get(Number(neighbor.dataset.song)) : null);
        }
        this.layout();
        if (focused) (neighbor?.querySelector('a') ?? byId('nav-search')).focus({preventScroll: true});
    }

    layout() {
        this.bar.hidden = !this.items.size;
        document.documentElement.classList.toggle('has-song-tabs', !this.bar.hidden);
        if (this.bar.hidden) return;
        const minimum = parseFloat(getComputedStyle(this.bar).getPropertyValue('--tab-min'));
        const overflow = this.items.size * minimum > this.bar.clientWidth;
        this.left.hidden = this.right.hidden = !overflow;
        if (overflow) {
            // Fit whole tabs, including the close buttons, even on a narrow phone.
            const visible = Math.max(1, Math.floor(this.strip.clientWidth / minimum));
            this.strip.style.setProperty('--tab-width', `${100 / visible}%`);
        }
        const current = this.strip.querySelector('[aria-current=page]')?.parentElement;
        if (current) {
            const start = current.offsetLeft;
            const end = start + current.offsetWidth;
            if (start < this.strip.scrollLeft) this.strip.scrollLeft = start;
            else if (end > this.strip.scrollLeft + this.strip.clientWidth) this.strip.scrollLeft = end - this.strip.clientWidth;
        }
        this.updateArrows();
    }

    updateArrows() {
        this.left.disabled = this.strip.scrollLeft <= 1;
        this.right.disabled = this.strip.scrollLeft + this.strip.clientWidth >= this.strip.scrollWidth - 1;
    }

    scroll(direction) {
        this.strip.scrollBy({left: direction * this.strip.clientWidth});
    }
}
