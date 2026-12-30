"use strict";

class SearchPicker {
    constructor(select) {
        this.select = select;
        const root = select.parentElement;
        this.trigger = root.querySelector('button');
        this.value = this.trigger.querySelector('span');
        this.menu = root.querySelector('.picker-menu');
        this.search = this.menu.querySelector('input');
        this.list = this.menu.querySelector('[role=listbox]');
        this.focusTarget = this.search ?? this.list;
        this.empty = this.menu.querySelector('[role=status]');
        this.clear = this.menu.querySelector('.picker-clear');

        if (!select.multiple) select.addEventListener('input', () => this.sync());
        this.trigger.addEventListener('click', event => {
            if (this.menu.hidden) this.open(event.detail === 0 || !matchMedia('(pointer: coarse)').matches);
            else this.close();
        });
        this.search?.addEventListener('input', event => {
            // Typing narrows the options without applying a library filter.
            event.stopPropagation();
            this.filter();
        });
        this.list.addEventListener('mousedown', event => event.preventDefault());
        this.list.addEventListener('click', event => {
            const option = event.target.closest('[role=option]');
            if (option) this.choose(option, !!event.target.closest('.exclude'));
        });
        if (select.multiple) {
            this.clear.addEventListener('click', () => {
                select.selectedIndex = -1;
                for (const option of select.querySelectorAll('[data-excluded]')) option.removeAttribute('data-excluded');
                this.search.value = '';
                this.filter();
                this.notify();
            });
            this.menu.querySelector('.picker-done').addEventListener('click', () => this.finish());
        }
        root.addEventListener('keydown', event => this.handleKey(event));
        const closeOutside = event => {
            if (!this.menu.hidden && !root.contains(event.target)) this.close();
        };
        document.addEventListener('pointerdown', closeOutside);
        document.addEventListener('focusin', closeOutside);
    }

    sync() {
        if (!this.select.multiple) this.close();
        this.trigger.disabled = this.select.disabled;
        const selected = this.select.selectedOptions;
        let label = selected.length > 1
            ? `${selected.length} selected` : selected[0]?.label ?? this.select.dataset.placeholder ?? '';
        if (this.select.multiple) {
            const excluded = this.select.querySelectorAll('[data-excluded]');
            if (excluded.length) {
                if (selected.length) label = `${selected.length} included · ${excluded.length} excluded`;
                else label = excluded.length > 1 ? `${excluded.length} excluded` : `− ${excluded[0].label}`;
            }
            this.value.classList.toggle('excluded', !!excluded.length && !selected.length);
            this.clear.disabled = !selected.length && !excluded.length;
            this.trigger.title = [...Array.from(selected, option => option.label),
                ...Array.from(excluded, option => `− ${option.label}`)].join(', ');
        }
        if (this.value.textContent !== label) {
            if (this.value.textContent) animateChange(this.value);
            this.value.textContent = label;
        }
    }

    open(focusSearch) {
        const {top, bottom} = this.trigger.getBoundingClientRect();
        const below = window.innerHeight - bottom;
        this.menu.hidden = false;
        this.trigger.setAttribute('aria-expanded', 'true');
        if (this.search) this.search.value = '';
        this.menu.classList.toggle('above', below < 300 && top > below);
        this.filter();
        if (!this.search || focusSearch) this.focusTarget.focus({preventScroll: true});
    }

    close() {
        if (this.menu.hidden) return;
        this.menu.hidden = true;
        this.trigger.setAttribute('aria-expanded', 'false');
    }

    finish() {
        this.close();
        this.trigger.focus({preventScroll: true});
    }

    filter() {
        const query = CatalogSearch.normalize(this.search?.value ?? '');
        const options = Array.from(this.select.options).filter(option =>
            !option.hidden && (!query || (option.value && CatalogSearch.normalize(option.label).includes(query))));
        // Keep checked options together on reopen, without moving rows as the user clicks.
        if (this.select.multiple) {
            const active = option => option.selected || option.hasAttribute('data-excluded');
            options.sort((a, b) => Number(active(b)) - Number(active(a)));
        }
        this.list.innerHTML = options.map(option => this.optionHtml(option)).join('');
        if (this.empty) this.empty.hidden = options.length > 0;
        this.highlight(this.list.querySelector('[aria-selected=true], .excluded') ?? this.list.firstElementChild);
    }

    optionHtml(option) {
        const label = Fmt.escape(option.label);
        const excluded = option.hasAttribute('data-excluded');
        const content = this.select.multiple
            ? `<span class="picker-check"></span>${label}
               <span class="exclude" aria-hidden="true" title="Exclude ${label} (Shift+Enter)">${Icons.svg('removed')}</span>`
            : label + (option.selected ? Icons.svg('check') : '');
        return `<div role="option" id="${this.select.id}-option-${option.index}" data-index="${option.index}"
                     aria-selected="${option.selected}"${excluded ? ' class="excluded" aria-description="Excluded"' : ''}>${content}</div>`;
    }

    highlight(option) {
        this.active?.classList.remove('active');
        this.active = option;
        if (!option) {
            this.focusTarget.removeAttribute('aria-activedescendant');
            return;
        }
        option.classList.add('active');
        this.focusTarget.setAttribute('aria-activedescendant', option.id);
        option.scrollIntoView({block: 'nearest'});
    }

    choose(option, exclude = false) {
        const index = Number(option.dataset.index);
        if (this.select.multiple) {
            const item = this.select.options[index];
            const excluded = exclude && !item.hasAttribute('data-excluded');
            item.selected = !exclude && !item.selected;
            item.toggleAttribute('data-excluded', excluded);
            option.classList.toggle('excluded', excluded);
            if (excluded) option.setAttribute('aria-description', 'Excluded');
            else option.removeAttribute('aria-description');
            option.setAttribute('aria-selected', String(item.selected));
            this.highlight(option);
        } else {
            this.finish();
            if (this.select.selectedIndex === index) return;
            this.select.selectedIndex = index;
        }
        this.notify();
    }

    notify() {
        this.select.dispatchEvent(new Event('input', {bubbles: true}));
        this.select.dispatchEvent(new Event('change', {bubbles: true}));
    }

    handleKey(event) {
        if (event.isComposing) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (this.menu.hidden) return this.open(true);
            const next = event.key === 'ArrowDown' ? this.active?.nextElementSibling : this.active?.previousElementSibling;
            if (next) this.highlight(next);
        } else if (!this.menu.hidden && event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.finish();
        } else if (event.target === this.list && (event.key === 'Home' || event.key === 'End')) {
            event.preventDefault();
            this.highlight(event.key === 'Home' ? this.list.firstElementChild : this.list.lastElementChild);
        } else if (event.target === this.focusTarget && (event.key === 'Enter' || (!this.search && event.key === ' '))) {
            event.preventDefault();
            if (this.active) this.choose(this.active, event.shiftKey);
        }
    }
}
