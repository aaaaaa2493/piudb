"use strict";

class SearchFilters {
    static MODE_ORDER = ['S', 'D', 'SP', 'DP', 'HDB', 'C', 'R'];
    static EXCLUDED_CONTROLS = '.check-row input[data-excluded], option[data-excluded]';

    static excludeName(name) {
        return 'exclude' + name[0].toUpperCase() + name.slice(1);
    }

    form = byId('filter-form');
    query = byId('query');
    allSongs = byId('all-songs');
    newCharts = byId('new-charts');
    levels = new LevelFilter();
    manualScope = null;
    pickers = Array.from(this.form.querySelectorAll('.search-picker select'), select => new SearchPicker(select));
    dialog = byId('filter-dialog');
    compact = matchMedia('(max-width: 860px)');

    constructor(update) {
        this.update = update;
        this.query.addEventListener('input', () => this.apply(this.query));
        this.form.addEventListener('input', event => {
            const input = event.target;
            if (input.matches('.check-row input')) this.setExcluded(input, false);
            this.apply(input);
        });
        this.form.addEventListener('click', event => {
            const button = event.target.closest('.check-row .exclude');
            if (!button) return;
            const input = button.parentElement.querySelector('input');
            this.setExcluded(input, !input.hasAttribute('data-excluded'));
            this.apply(input);
        });
        this.form.addEventListener('submit', event => {
            event.preventDefault();
            this.dialog.close();
        });
        this.form.addEventListener('reset', event => {
            event.preventDefault();
            this.query.value = '';
            this.manualScope = null;
            for (const input of this.controls()) this.clear(input);
            this.levels.setModes([], '');
            update();
        });
        byId('active-filters').addEventListener('click', event => {
            const chip = event.target.closest('[data-remove]');
            if (!chip) return;
            const filter = this.chips[chip.dataset.remove];
            if (filter.input) this.clear(filter.input);
            else this.levels.remove(filter);
            this.apply(filter.input);
        });

        this.placeResultType();
        byId('open-filters').addEventListener('click', () => {
            this.dialog.append(this.form);
            this.placeResultType();
            this.dialog.showModal();
            byId('open-filters').setAttribute('aria-expanded', 'true');
        });
        for (const id of ['show-results', 'close-filters']) {
            byId(id).addEventListener('click', () => this.dialog.close());
        }
        this.dialog.addEventListener('close', () => {
            for (const picker of this.pickers) picker.close();
            byId('filters').append(this.form);
            this.placeResultType();
            byId('open-filters').setAttribute('aria-expanded', 'false');
        });
        const changeLayout = () => {
            for (const picker of this.pickers) picker.close();
            this.dialog.close();
            this.placeResultType();
        };
        if (this.compact.addEventListener) this.compact.addEventListener('change', changeLayout);
        else this.compact.addListener(changeLayout);
    }

    setExcluded(input, excluded) {
        if (excluded) input.checked = false;
        input.toggleAttribute('data-excluded', excluded);
        input.closest('.check-row').querySelector('.exclude').setAttribute('aria-pressed', String(excluded));
        if (excluded) input.setAttribute('aria-label', `${input.value}, excluded`);
        else input.removeAttribute('aria-label');
    }

    placeResultType() {
        const switcher = byId('result-type');
        if (this.compact.matches && !this.dialog.contains(this.form)) {
            byId('heading').after(switcher);
        } else {
            this.form.querySelector('.filter-title').after(switcher);
        }
    }

    clear(input) {
        if (input.type === 'checkbox') {
            input.checked = false;
            if (input.hasAttribute('data-excluded')) this.setExcluded(input, false);
        } else if (input instanceof HTMLOptionElement) {
            input.selected = false;
            input.removeAttribute('data-excluded');
        } else input.value = '';
    }

    controls() {
        const selected = '.check input:checked, .mode input:checked, input[type=number], select[multiple] option:checked';
        return [...this.form.querySelectorAll(`${selected}, ${SearchFilters.EXCLUDED_CONTROLS}`)].filter(input => input.value !== '');
    }

    values() {
        const values = new FormData(this.form);
        for (const input of this.form.querySelectorAll(SearchFilters.EXCLUDED_CONTROLS)) {
            values.append(SearchFilters.excludeName(input.name ?? input.parentElement.name), input.value);
        }
        return values;
    }

    apply(changed) {
        if (changed?.name === 'mode') this.levels.setModes();
        if (changed === this.allSongs) this.manualScope = this.allSongs.checked;
        this.syncScope();
        this.update(changed);
    }

    syncScope() {
        this.allSongs.checked = this.manualScope ?? (!!this.query.value.trim() && !this.newCharts.checked);
    }

    restore(params) {
        this.query.value = params.get('q') ?? '';
        const all = params.get('all');
        this.manualScope = all === '1' ? true : all === '0' ? false : null;
        this.newCharts.checked = params.get('newCharts') === '1';
        this.syncScope();
        for (const input of this.form.querySelectorAll('input[type=number]')) {
            input.value = params.get(input.name) ?? '';
        }
    }

    writeParams(params) {
        if (this.query.value) params.set('q', this.query.value);
        // An automatic scope must keep following the query when the link is reopened.
        if (this.manualScope !== null) params.set('all', this.manualScope ? '1' : '0');
        if (this.newCharts.checked) params.set('newCharts', '1');
        for (const [name, value] of this.values()) {
            if (value) params.append(name, name === 'mode' ? Fmt.mode(value) : value);
        }
        for (const value of this.levels.values()) params.append('level', value);
    }

    get searchAllVersions() {
        return this.allSongs.checked && !this.newCharts.checked;
    }

    selections(values, excluded) {
        const selected = name => new Set(values.getAll(excluded ? SearchFilters.excludeName(name) : name));
        return {
            categories: selected('category'),
            cuts: selected('cut'),
            artists: selected('artist'),
            stepmakers: selected('stepmaker'),
            visuals: selected('visual'),
            labels: selected('label'),
            songDebuts: selected('songDebut'),
            chartDebuts: selected('chartDebut'),
        };
    }

    read() {
        const values = this.values();
        // An explicitly checked mode includes every level until narrowed in the grid.
        const levelsByMode = values.has('mode') ? this.levels.byMode
            : new Map([...this.levels.byMode].filter(([, levels]) => levels.size));
        return {
            query: this.query.value,
            levelsByMode,
            ...this.selections(values, false),
            excluded: this.selections(values, true),
            minBpm: byId('min-bpm').value ? byId('min-bpm').valueAsNumber : null,
            maxBpm: byId('max-bpm').value ? byId('max-bpm').valueAsNumber : null,
            newCharts: this.newCharts.checked,
        };
    }

    showActive() {
        for (const picker of this.pickers) picker.sync();
        const previous = new Map(this.chips?.map(chip => [chip.label, chip.excluded]));
        this.chips = this.controls().map(input => {
            let label = input.value;
            if (input.id === 'min-bpm') label = `BPM ≥ ${label}`;
            if (input.id === 'max-bpm') label = `BPM ≤ ${label}`;
            if (input.id === 'all-songs') label = 'All songs';
            if (input.id === 'new-charts') label = 'New charts';
            if (input.name === 'mode') label = input.closest('label').title;
            if (input instanceof HTMLOptionElement) label = `${byId(input.parentElement.id + '-label').textContent}: ${label}`;
            return {label, input, excluded: input.hasAttribute('data-excluded')};
        });
        this.chips.push(...this.levels.chips());
        const active = byId('active-filters');
        active.innerHTML = this.chips.map(({label, excluded}, index) => HtmlPresets.chip(index, label, excluded)).join('');
        this.chips.forEach(({label, excluded}, index) => {
            if (!previous.has(label) || previous.get(label) !== excluded) animateChange(active.children[index]);
        });
        this.form.querySelector('.reset').disabled = this.manualScope === null && !this.chips.length && !this.query.value;
        byId('filter-count').hidden = !this.chips.length;
        byId('filter-count').textContent = this.chips.length;
    }

    setOptions(songs, catalog, params) {
        const previous = params ?? this.values();
        const charts = songs.flatMap(song => song.charts);
        const modeCodes = new Set(charts.map(chart => chart.mode));
        const names = catalog.modes.filter(mode => modeCodes.has(mode.code))
            .sort((a, b) => SearchFilters.MODE_ORDER.indexOf(a.code) - SearchFilters.MODE_ORDER.indexOf(b.code));
        if (modeCodes.has('?')) names.push({code: '?', name: 'Unknown'});
        byId('mode-options').innerHTML = names.map(({code, name}) =>
            `<label class="mode" data-mode="${Fmt.escape(code)}" title="${Fmt.escape(name)}">
                <input type="checkbox" name="mode" value="${Fmt.escape(code)}">
                <span><b>${Fmt.escape(Fmt.mode(code))}</b>${Fmt.escape(Fmt.modeName(name))}</span>
            </label>`).join('');
        this.setChecks('categories', 'category', songs);
        this.setChecks('cuts', 'cut', songs);
        this.setSelect('artist', songs.flatMap(song => song.artists));
        this.setSelect('stepmaker', charts.flatMap(chart => chart.stepmakers));
        this.setSelect('visual', songs.flatMap(song => song.visualArtists));
        this.setSelect('label', [...songs, ...charts].flatMap(item => item.labels));
        const mixOrder = catalog.mixes.map(mix => mix.name);
        this.setSelect('songDebut', songs.map(song => catalog.debutMixName(song)), mixOrder);
        this.setSelect('chartDebut', charts.map(chart => catalog.debutMixName(chart)), mixOrder);

        // Keep selections that still exist in the search scope.
        const modes = new Set(previous.getAll('mode'));
        for (const input of byId('mode-options').querySelectorAll('input')) {
            input.checked = modes.has(input.value) || modes.has(Fmt.mode(input.value));
        }
        for (const input of this.form.querySelectorAll('.check-row input')) {
            input.checked = previous.getAll(input.name).includes(input.value);
            this.setExcluded(input, previous.getAll(SearchFilters.excludeName(input.name)).includes(input.value));
        }
        this.levels.setOptions(charts, params?.getAll('level'));
        for (const picker of this.pickers) {
            picker.close();
            if (!picker.select.multiple) continue;
            const selected = new Set(previous.getAll(picker.select.name));
            const excluded = new Set(previous.getAll(SearchFilters.excludeName(picker.select.name)));
            for (const option of picker.select.options) {
                option.toggleAttribute('data-excluded', excluded.has(option.value));
                option.selected = selected.has(option.value) && !excluded.has(option.value);
            }
        }
    }

    setChecks(id, name, songs) {
        const counts = new Map();
        for (const song of songs) {
            if (song[name]) counts.set(song[name], (counts.get(song[name]) ?? 0) + 1);
        }
        byId(id).innerHTML = [...counts].sort((a, b) => b[1] - a[1]).map(([value, count]) =>
            HtmlPresets.checkbox(name, value, count)
        ).join('');
        byId(id).parentElement.hidden = counts.size === 0;
    }

    setSelect(id, values, order) {
        const select = byId(id);
        const unique = new Set(values);
        const options = order ? order.filter(value => unique.has(value)) : [...unique].sort(CatalogSearch.collator.compare);
        select.innerHTML = HtmlPresets.options(options, value => value, value => value);
        select.closest('fieldset').hidden = !options.length;
    }
}
