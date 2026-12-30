"use strict";

class LevelFilter {
    mode = byId('level-mode');
    grid = byId('level-options');
    levels = [];
    byMode = new Map();

    constructor() {
        this.mode.addEventListener('input', event => {
            // Changing the editing target leaves the search and its URL intact.
            event.stopPropagation();
            this.render();
        });
        this.grid.addEventListener('input', event => {
            const {value, checked} = event.target;
            this.toggle(this.mode.value, value, checked);
            this.render();
        });
    }

    toggle(mode, level, checked) {
        for (const [code, levels] of this.byMode) {
            if (mode && mode !== code) continue;
            if (checked) levels.add(level);
            else levels.delete(level);
        }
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
    get sharedLevels() {
        const [first, ...others] = this.byMode.values();
        const same = others.every(levels => levels.size === first.size && [...levels].every(level => first.has(level)));
        return same ? first : null;
    }

    values() {
        const shared = this.sharedLevels;
        if (shared) return this.levels.filter(level => shared.has(level));
        return [...this.byMode].flatMap(([code, levels]) =>
            this.levels.filter(level => levels.has(level)).map(level => Fmt.mode(code) + level));
    }

    chips() {
        const shared = this.sharedLevels;
        if (shared) return this.levels.filter(level => shared.has(level))
            .map(level => ({label: `Lv. ${level}`, mode: '', levels: [level]}));

        const chips = [];
        for (const [mode, levels] of this.byMode) {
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
            const end = levels.length > 1 ? `–${levels[levels.length - 1]}` : '';
            return {label: `${Fmt.mode(mode)}${levels[0]}${end}`, mode, levels};
        });
    }

    remove({mode, levels}) {
        for (const level of levels) this.toggle(mode, level, false);
        this.render();
    }

    render() {
        const mode = this.mode.value;
        const separate = !mode && !this.sharedLevels;
        if (mode) this.grid.dataset.mode = mode;
        else delete this.grid.dataset.mode;
        this.grid.classList.toggle('separate', separate);
        const modes = [...this.byMode.keys()];
        for (const input of this.grid.querySelectorAll('input')) {
            const selected = modes.filter(code => this.byMode.get(code).has(input.value));
            input.checked = mode ? selected.includes(mode) : selected.length === this.byMode.size;
            input.indeterminate = separate && selected.length > 0 && !input.checked;
            const marks = input.parentElement.querySelector('.level-marks');
            marks.innerHTML = separate ? selected.map(code => `<i data-mode="${Fmt.escape(code)}"></i>`).join('') : '';
            input.title = separate ? selected.map(code => Fmt.mode(code) + input.value).join(', ') : '';
        }
    }
}
