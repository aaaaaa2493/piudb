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
            if (option) this.choose(option);
        });
        if (select.multiple) {
            this.clear.addEventListener('click', () => {
                select.selectedIndex = -1;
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
        const label = selected.length > 1
            ? `${selected.length} selected` : selected[0]?.label ?? this.select.dataset.placeholder ?? '';
        if (this.value.textContent !== label) {
            if (this.value.textContent) animateChange(this.value);
            this.value.textContent = label;
        }
        if (this.select.multiple) {
            this.clear.disabled = !selected.length;
            this.trigger.title = Array.from(selected, option => option.label).join(', ');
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
        if (this.select.multiple) options.sort((a, b) => Number(b.selected) - Number(a.selected));
        this.list.innerHTML = options.map(option =>
            `<div role="option" id="${this.select.id}-option-${option.index}" data-index="${option.index}"
                  aria-selected="${option.selected}">${this.select.multiple ? '<span class="picker-check"></span>' : ''}
                ${Fmt.escape(option.label)}${!this.select.multiple && option.selected ? Icons.svg('check') : ''}</div>`
        ).join('');
        if (this.empty) this.empty.hidden = options.length > 0;
        this.highlight(this.list.querySelector('[aria-selected=true]') ?? this.list.firstElementChild);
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

    choose(option) {
        const index = Number(option.dataset.index);
        if (this.select.multiple) {
            const item = this.select.options[index];
            item.selected = !item.selected;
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
            if (this.active) this.choose(this.active);
        }
    }
}
