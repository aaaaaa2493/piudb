"use strict";

class Icons {
    static paths = {
        disc: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM6 10a6 6 0 0 1 4-4m8 8a6 6 0 0 1-4 4',
        steps: 'M3 9V3h6M3 3l7 7m11-1V3h-6m6 0-7 7M3 15v6h6m-6 0 7-7m11 1v6h-6m6 0-7-7',
        layers: 'm12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
        chevron: 'm6 9 6 6 6-6',
        sliders: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 4v4m10 2v4m-8 2v4',
        reset: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
        added: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM7.5 12h9M12 7.5v9',
        removed: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM7.5 12h9',
        rerate: 'M7 21V3M3 7l4-4 4 4M17 3v18m-4-4 4 4 4-4',
        check: 'm4 12 5 5L20 6',
        close: 'M6 6l12 12M18 6 6 18',
        pin: 'm15 3 6 6-2 1-4 4v4l-1 1-9-9 1-1h4l4-4zM9.5 14.5 3 21',
        shuffle: 'M3 6h2c6 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-4m4-5c1-2 2-3 4-3h3m-3-3 3 3-3 3',
        grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
        list: 'M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2',
        search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5',
        sort: 'M3 5h13M3 10h10M3 15h6m9-6v11m-4-4 4 4 4-4',
        pulse: 'M2 12h5l3-9 4 18 3-9h5',
        back: 'M20 12H4m7-7-7 7 7 7',
        link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
        youtube: 'M12 4c-3 0-7.5 0-9 .7C1.4 5.5 1 7.5 1 12s.4 6.5 2 7.3c1.5.7 6 .7 9 .7s7.5 0 9-.7c1.6-.8 2-2.8 2-7.3s-.4-6.5-2-7.3C19.5 4 15 4 12 4ZM10 8l6.5 4-6.5 4Z',
        history: 'M3 4v5h5M3 9a9 9 0 1 1 0 6M12 7v5l3 2',
        changes: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M8 10h5m-2.5-2.5v5M8 17h8',
        sun: 'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41',
        moon: 'M20.9 13.4A9 9 0 0 1 10.6 3.1a9 9 0 1 0 10.3 10.3Z',
        info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 8h.01M12 12v4',
        image: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 4 4 4-5 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
        expand: 'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
        arrow: 'M5 12h14m-6-6 6 6-6 6',
    };

    static svg(name) {
        return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="${this.paths[name]}"></path>
                </svg>`;
    }

    static init() {
        document.querySelectorAll('[data-icon]').forEach(icon => icon.outerHTML = this.svg(icon.dataset.icon));
    }
}
