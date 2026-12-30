"use strict";

class SearchResults {
    static BATCH_SIZE = 36;
    static PRELOAD = 600;
    container = byId('results');
    view = 'grid';
    matches = [];

    constructor(open, onViewChange) {
        this.container.addEventListener('click', event => {
            const card = event.target.closest('[data-result]');
            if (!card || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            open(this.matches[card.dataset.result]);
        });
        byId('views').addEventListener('click', event => {
            const button = event.target.closest('[data-view]');
            if (!button || button.dataset.view === this.view) return;
            this.setView(button.dataset.view);
            this.render(true);
            onViewChange();
        });
        if (window.IntersectionObserver) {
            this.observer = new IntersectionObserver(entries => {
                const last = this.container.lastElementChild;
                if (entries.some(entry => entry.target === last && entry.isIntersecting)) {
                    this.observer.unobserve(last);
                    this.appendBatch();
                }
            }, {rootMargin: `0px 0px ${SearchResults.PRELOAD}px`});
        } else {
            this.checkScroll = () => {
                if (this.displayed >= this.matches.length || !this.container.offsetHeight) return;
                const top = this.container.lastElementChild.getBoundingClientRect().top;
                if (top <= window.innerHeight + SearchResults.PRELOAD) this.appendBatch();
            };
            window.addEventListener('scroll', this.checkScroll, {passive: true});
            window.addEventListener('resize', this.checkScroll);
        }
    }

    setView(view) {
        this.view = view === 'list' ? 'list' : 'grid';
        for (const button of byId('views').children) {
            button.setAttribute('aria-pressed', String(button.dataset.view === this.view));
        }
    }

    randomMatch() {
        return this.matches[Math.floor(Math.random() * this.matches.length)];
    }

    show(matches, section, patch, reveal) {
        const changedView = this.section !== section || this.patch !== patch;
        this.matches = matches;
        this.section = section;
        this.patch = patch;
        const isSongs = section === 'songs';
        byId('heading').textContent = isSongs ? 'Song library' : 'Chart library';
        byId('random').querySelector('span').textContent = isSongs ? 'Random song' : 'Random chart';
        byId('views').hidden = !isSongs;

        const songs = isSongs ? matches.length : new Set(matches.map(item => item.song.id)).size;
        const charts = isSongs ? matches.reduce((count, item) => count + item.charts.length, 0) : matches.length;
        const songCount = `${Fmt.number.format(songs)} ${songs === 1 ? 'song' : 'songs'}`;
        const chartCount = `${Fmt.number.format(charts)} ${charts === 1 ? 'chart' : 'charts'}`;
        byId('counts').textContent = isSongs ? `${songCount}  ·  ${chartCount}` : `${chartCount}  ·  ${songCount}`;
        byId('random').disabled = !matches.length;
        byId('show-results').textContent = `Show ${isSongs ? songCount : chartCount}`;
        this.render(changedView || reveal);
    }

    render(reveal) {
        this.observer?.disconnect();
        this.displayed = 0;
        this.container.className = this.section === 'songs' ? this.view : 'list charts';
        // Keep typing and infinite scrolling free of entrance animations.
        if (reveal) this.container.classList.add('reveal');
        this.container.textContent = '';
        if (this.matches.length) this.appendBatch();
        else this.container.innerHTML = HtmlPresets.emptyResults();
    }

    appendBatch() {
        const end = Math.min(this.displayed + SearchResults.BATCH_SIZE, this.matches.length);
        const grid = this.container.classList.contains('grid');
        let html = '';
        while (this.displayed < end) {
            const i = this.displayed++;
            html += grid ? HtmlPresets.songCard(this.matches[i], i, this.patch)
                : HtmlPresets.resultRow(this.matches[i], i, this.patch);
        }
        this.container.insertAdjacentHTML('beforeend', html);
        if (end === this.matches.length) return;
        if (this.observer) this.observer.observe(this.container.lastElementChild);
        else requestAnimationFrame(this.checkScroll);
    }
}
