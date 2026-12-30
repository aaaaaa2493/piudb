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

    show(matches, section, patch, {reveal, previous} = {}) {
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
        this.render(changedView || reveal, previous);
    }

    render(reveal, previous) {
        this.observer?.disconnect();
        this.displayed = 0;
        this.container.className = this.section === 'songs' ? this.view : 'list charts';
        // Keep typing and infinite scrolling free of entrance animations.
        if (reveal && !previous) this.container.classList.add('reveal');
        this.container.textContent = '';
        if (this.matches.length) this.appendBatch(previous);
        else this.container.innerHTML = HtmlPresets.emptyResults();
        if (previous) this.animateGrid(previous, reveal);
    }

    appendBatch(previous) {
        const end = Math.min(this.displayed + SearchResults.BATCH_SIZE, this.matches.length);
        const grid = this.container.classList.contains('grid');
        let html = '';
        while (this.displayed < end) {
            const i = this.displayed++;
            const match = this.matches[i];
            const old = previous?.get(match.song.id);
            if (!old || old.match.other !== match.other) {
                html += grid ? HtmlPresets.songCard(match, i, this.patch) : HtmlPresets.resultRow(match, i, this.patch);
                continue;
            }
            if (html) this.container.insertAdjacentHTML('beforeend', html);
            html = '';
            old.card.dataset.result = i;
            this.updateRatings(old.card, old.match.charts, match.charts);
            this.container.append(old.card);
        }
        if (html) this.container.insertAdjacentHTML('beforeend', html);
        if (end === this.matches.length) return;
        if (this.observer) this.observer.observe(this.container.lastElementChild);
        else requestAnimationFrame(this.checkScroll);
    }

    updateRatings(card, before, after) {
        // Keep the common prefix still. The rest can wrap to different rows.
        let same = 0;
        while (same < before.length && before[same].id === after[same]?.id) same++;
        if (same === before.length && same === after.length) return;

        const old = card.querySelector('.ratings:not([aria-hidden])');
        old.insertAdjacentHTML('afterend', HtmlPresets.ratings(after));
        const ratings = old.nextElementSibling;
        const entering = same ? [...ratings.children].slice(same) : [ratings];
        for (const element of entering) {
            element.animate([{opacity: 0, transform: 'translateY(4px)'}, {opacity: 1, transform: 'none'}],
                {duration: 160, delay: same < before.length ? 60 : 0, easing: 'ease-out', fill: 'backwards'});
        }
        if (same === before.length) return old.remove();
        for (let i = 0; i < same; i++) old.children[i].style.visibility = 'hidden';
        this.fadeOut(old);
    }

    fadeOut(element) {
        element.setAttribute('aria-hidden', 'true');
        const fade = element.animate([{opacity: 1}, {opacity: 0}], {duration: 90, fill: 'forwards'});
        fade.onfinish = fade.oncancel = () => element.remove();
    }

    gridLayout() {
        if (!this.container.classList.contains('grid') || !this.container.animate || !this.container.getAnimations
            || !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;

        const cards = new Map();
        // Filtering starts over at the first batch. Only animate cards near the viewport.
        const end = Math.min(this.displayed, SearchResults.BATCH_SIZE);
        for (let i = 0; i < end; i++) {
            const card = this.container.children[i];
            const match = this.matches[i];
            const box = card.getBoundingClientRect();
            if (box.top > window.innerHeight + SearchResults.PRELOAD || box.bottom < 0) continue;
            cards.set(match.song.id, {card, match, box});
        }
        return cards;
    }

    animateGrid(previous, reveal) {
        // Measure the in-flight positions before cancelling a previous move on a rapid toggle.
        const moves = [...previous.values()].flatMap(({card}) => card.getAnimations());
        for (const move of moves) move.cancel();
        const current = this.gridLayout();
        for (const [id, {card, box}] of current) {
            const old = previous.get(id);
            if (!old) {
                if (reveal) animateChange(card);
                continue;
            }
            const dx = old.box.left - box.left;
            const dy = old.box.top - box.top;
            const dh = old.box.height - box.height;
            if (dx || dy || dh) {
                // Offset the height change so the grid stays at its final row positions.
                card.animate([
                    {translate: `${dx}px ${dy}px`, height: `${old.box.height}px`, marginBottom: `${-dh}px`},
                    {translate: 'none', height: `${box.height}px`, marginBottom: '0px'}
                ], {duration: 240, easing: 'cubic-bezier(.2, .75, .25, 1)'});
            }
        }
        if (!reveal) return;
        // Keep departing cards outside the live grid so they cannot affect order or receive clicks.
        for (const [id, {card, box}] of previous) {
            if (current.has(id) || card.isConnected || box.top >= window.innerHeight) continue;
            card.removeAttribute('href');
            card.removeAttribute('data-result');
            Object.assign(card.style, {
                left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`
            });
            this.container.before(card);
            this.fadeOut(card);
        }
    }
}
