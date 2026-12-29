"use strict";

class Theme {
    static STORAGE = 'piudb.theme';

    static apply(theme) {
        const light = theme === 'light';
        document.documentElement.dataset.theme = light ? 'light' : 'dark';
        document.querySelector('meta[name=theme-color]').content = light ? '#f5f6f9' : '#101116';
        const button = document.getElementById('theme-toggle');
        if (!button) return;
        button.title = light ? 'Switch to dark theme' : 'Switch to light theme';
        button.setAttribute('aria-label', button.title);
        button.innerHTML = Icons.svg(light ? 'sun' : 'moon');
    }

    static init() {
        const root = document.documentElement;
        this.apply(root.dataset.theme);
        document.getElementById('theme-toggle').addEventListener('click', () => {
            this.apply(root.dataset.theme === 'light' ? 'dark' : 'light');
            try {
                localStorage.setItem(this.STORAGE, root.dataset.theme);
            } catch { /* The theme still works when storage is disabled. */ }
        });
        window.addEventListener('storage', event => {
            if (event.key === this.STORAGE) this.apply(event.newValue);
        });
    }
}

// Restore the palette before loading the stylesheets, including on error pages.
try {
    Theme.apply(localStorage.getItem(Theme.STORAGE));
} catch { /* Keep the default dark theme. */ }
