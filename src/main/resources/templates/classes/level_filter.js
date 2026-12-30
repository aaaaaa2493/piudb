"use strict";

class LevelFilter {
    mode = byId('level-mode');
    grid = byId('level-options');
    levels = [];
    byMode = new Map();
    drag = null;

    constructor() {
        this.mode.addEventListener('input', event => {
            // Changing the editing target leaves the search and its URL intact.
            event.stopPropagation();
            this.render();
        });
        this.grid.addEventListener('input', event => {
            // Keyboard and assistive technology still operate the native checkboxes.
            if (event.target === this.grid) return;
            const {value, checked} = event.target;
            this.byMode = this.selection(this.mode.value, [value], checked);
            this.render();
        });
        this.grid.addEventListener('click', event => {
            // A tap can generate a second checkbox toggle after pointerup.
            if (window.PointerEvent && event.detail) event.preventDefault();
        });
        this.grid.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.button !== 0 || !event.target.matches('input')) return;
            this.grid.setPointerCapture(event.pointerId);
            this.drag = {id: event.pointerId, start: this.levels.indexOf(event.target.value), checked: !event.target.checked};
            this.preview(event.target);
        });
        this.grid.addEventListener('pointermove', event => {
            if (this.drag?.id === event.pointerId) this.preview(document.elementFromPoint(event.clientX, event.clientY));
        });
        this.grid.addEventListener('pointerup', event => {
            if (this.drag?.id !== event.pointerId) return;
            const target = document.elementFromPoint(event.clientX, event.clientY);
            if (!this.grid.contains(target)) return this.cancelDrag();
            this.preview(target);
            this.byMode = this.drag.selection;
            this.drag = null;
            this.grid.dispatchEvent(new Event('input', {bubbles: true}));
        });
        for (const type of ['pointercancel', 'lostpointercapture']) {
            this.grid.addEventListener(type, event => {
                if (this.drag?.id === event.pointerId) this.cancelDrag();
            });
        }
    }

    cancelDrag() {
        this.drag = null;
        this.render();
    }

    preview(input) {
        if (!input?.matches('.level input') || this.drag.end === input.value) return;
        this.drag.end = input.value;
        const {start, checked} = this.drag;
        const end = this.levels.indexOf(input.value);
        const range = this.levels.slice(Math.min(start, end), Math.max(start, end) + 1);
        // Always invert against the committed levels, even when the pointer retraces its path.
        this.drag.selection = this.selection(this.mode.value, range, start === end ? checked : undefined);
        this.render(this.drag.selection);
    }

    selection(mode, range, checked) {
        const modes = mode ? [mode] : [...this.byMode.keys()];
        const result = new Map(this.byMode);
        for (const code of modes) result.set(code, new Set(this.byMode.get(code)));
        for (const level of range) {
            // A drag toggles the whole cell. A partial selection counts as selected.
            const select = checked ?? !modes.some(code => this.byMode.get(code).has(level));
            for (const code of modes) {
                if (select) result.get(code).add(level);
                else result.get(code).delete(level);
            }
        }
        return result;
    }

    setOptions(charts, values = this.values()) {
        const levels = new Set(charts.map(chart => chart.level));
        this.levels = [...levels].sort((a, b) => (a ?? Infinity) - (b ?? Infinity)).map(Fmt.level);
        this.grid.innerHTML = this.levels.map(level =>
            `<label class="level">
                <input type="checkbox" value="${level}">
                <span>${level}<i class="level-marks" aria-hidden="true"></i></span>
            </label>`).join('');
        this.setModes(values);
    }

    setModes(values = this.values(), current = this.mode.value) {
        this.drag = null;
        const available = [...byId('mode-options').querySelectorAll('input')];
        const checked = available.filter(input => input.checked);
        const modes = checked.length ? checked : available;
        const all = modes.length === 1 ? '' : '<option value="">All modes</option>';
        this.mode.innerHTML = all + HtmlPresets.options(modes,
            input => input.value, input => Fmt.modeName(input.closest('label').title));
        if (!this.mode.disabled && modes.some(input => input.value === current)) this.mode.value = current;
        this.mode.disabled = modes.length < 2;

        const selected = new Set(values);
        this.byMode.clear();
        for (const {value: code} of modes) {
            const mode = Fmt.mode(code);
            const levels = this.levels.filter(level =>
                selected.has(level) || selected.has(mode + level) || selected.has(code + level));
            this.byMode.set(code, new Set(levels));
        }
        this.render();
    }

    // Keep the original level=18 links when all selected modes use the same levels.
    sharedLevels(byMode = this.byMode) {
        const [first, ...others] = byMode.values();
        const same = others.every(levels => levels.size === first.size && [...levels].every(level => first.has(level)));
        return same ? first : null;
    }

    values() {
        const shared = this.sharedLevels();
        if (shared) return this.levels.filter(level => shared.has(level));
        return [...this.byMode].flatMap(([code, levels]) =>
            this.levels.filter(level => levels.has(level)).map(level => Fmt.mode(code) + level));
    }

    chips() {
        const shared = this.sharedLevels();
        const chips = [];
        for (const [mode, levels] of shared ? [['', shared]] : this.byMode) {
            let range;
            for (const level of this.levels) {
                if (!levels.has(level)) continue;
                if (range && Number(level) === Number(range[range.length - 1]) + 1) {
                    range.push(level);
                } else {
                    range = [level];
                    chips.push({mode, levels: range});
                }
            }
        }
        return chips.map(({mode, levels}) => {
            const prefix = mode ? Fmt.mode(mode) : 'Lv. ';
            const end = levels.length > 1 ? `–${levels[levels.length - 1]}` : '';
            return {label: `${prefix}${levels[0]}${end}`, mode, levels};
        });
    }

    remove({mode, levels}) {
        this.byMode = this.selection(mode, levels, false);
        this.render();
    }

    render(byMode = this.byMode) {
        const mode = this.mode.value;
        const separate = !mode && !this.sharedLevels(byMode);
        if (mode) this.grid.dataset.mode = mode;
        else delete this.grid.dataset.mode;
        this.grid.classList.toggle('separate', separate);
        const modes = mode ? [mode] : [...byMode.keys()];
        for (const input of this.grid.querySelectorAll('input')) {
            const selected = modes.filter(code => byMode.get(code).has(input.value));
            input.checked = selected.length === modes.length;
            input.indeterminate = separate && selected.length > 0 && !input.checked;
            const marks = input.parentElement.querySelector('.level-marks');
            marks.innerHTML = separate ? selected.map(code => `<i data-mode="${Fmt.escape(code)}"></i>`).join('') : '';
            if (separate && selected.length) input.title = selected.map(code => Fmt.mode(code) + input.value).join(', ');
            else input.removeAttribute('title');
        }
    }
}
