"use strict";

class SearchFilters {
    form = byId('filter-form');
    query = byId('query');
    allSongs = byId('all-songs');
    newCharts = byId('new-charts');
    manualScope = null;
    pickers = Array.from(this.form.querySelectorAll('.search-picker select'), select => new SearchPicker(select));
    dialog = byId('filter-dialog');
    compact = matchMedia('(max-width: 860px)');

    constructor(update) {
        this.update = update;
        this.query.addEventListener('input', () => this.apply());
        this.form.addEventListener('input', event => this.apply(event.target));
        this.form.addEventListener('submit', event => {
            event.preventDefault();
            this.dialog.close();
        });
        this.form.addEventListener('reset', event => {
            event.preventDefault();
            this.query.value = '';
            this.manualScope = null;
            for (const input of this.controls()) this.clear(input);
            update();
        });
        byId('active-filters').addEventListener('click', event => {
            const chip = event.target.closest('[data-remove]');
            if (!chip) return;
            const input = this.controls()[chip.dataset.remove];
            this.clear(input);
            this.apply(input);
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

    placeResultType() {
        const switcher = byId('result-type');
        if (this.compact.matches && !this.dialog.contains(this.form)) {
            byId('heading').after(switcher);
        } else {
            this.form.querySelector('.filter-title').after(switcher);
        }
    }

    clear(input) {
        if (input.type === 'checkbox') input.checked = false;
        else if (input instanceof HTMLOptionElement) input.selected = false;
        else input.value = '';
    }

    controls() {
        return [...this.form.querySelectorAll('input[type=checkbox]:checked, input[type=number], option:checked')]
            .filter(input => input.value !== '');
    }

    apply(changed) {
        if (changed === this.allSongs) this.manualScope = this.allSongs.checked;
        this.syncScope();
        this.update();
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
        for (const [name, value] of new FormData(this.form)) {
            if (value) params.append(name, value);
        }
    }

    get searchAllVersions() {
        return this.allSongs.checked && !this.newCharts.checked;
    }

    read() {
        const values = new FormData(this.form);
        return {
            query: this.query.value,
            modes: new Set(values.getAll('mode')),
            levels: new Set(values.getAll('level')),
            categories: new Set(values.getAll('category')),
            cuts: new Set(values.getAll('cut')),
            minBpm: byId('min-bpm').value ? byId('min-bpm').valueAsNumber : null,
            maxBpm: byId('max-bpm').value ? byId('max-bpm').valueAsNumber : null,
            artists: new Set(values.getAll('artist')),
            stepmakers: new Set(values.getAll('stepmaker')),
            visuals: new Set(values.getAll('visual')),
            labels: new Set(values.getAll('label')),
            songDebuts: new Set(values.getAll('songDebut')),
            chartDebuts: new Set(values.getAll('chartDebut')),
            newCharts: this.newCharts.checked,
        };
    }

    showActive() {
        for (const picker of this.pickers) picker.sync();
        const controls = this.controls();
        byId('active-filters').innerHTML = controls.map((input, index) => {
            let label = input.value;
            if (input.id === 'min-bpm') label = `BPM ≥ ${label}`;
            if (input.id === 'max-bpm') label = `BPM ≤ ${label}`;
            if (input.id === 'all-songs') label = 'All songs';
            if (input.id === 'new-charts') label = 'New charts';
            if (input.name === 'level') label = `Lv. ${label}`;
            if (input.name === 'mode') label = input.closest('label').title;
            if (input instanceof HTMLOptionElement) label = `${byId(input.parentElement.id + '-label').textContent}: ${label}`;
            return HtmlPresets.chip(index, label);
        }).join('');
        this.form.querySelector('.reset').disabled = this.manualScope === null && !controls.length && !this.query.value;
        byId('filter-count').hidden = !controls.length;
        byId('filter-count').textContent = controls.length;
    }

    setOptions(songs, catalog, previous = new FormData(this.form)) {
        const charts = songs.flatMap(song => song.charts);
        const modeCodes = new Set(charts.map(chart => chart.mode));
        const names = catalog.modes.filter(mode => modeCodes.has(mode.code));
        if (modeCodes.has('?')) names.push({code: '?', name: 'Unknown'});
        byId('mode-options').innerHTML = names.map(({code, name}) =>
            `<label class="mode" data-mode="${Fmt.escape(code)}" title="${Fmt.escape(name)}">
                <input type="checkbox" name="mode" value="${Fmt.escape(code)}">
                <span><b>${Fmt.escape(Fmt.mode(code))}</b>${Fmt.escape(name.replace(' Performance', ' Perf.'))}</span>
            </label>`).join('');
        const levels = new Set(charts.map(chart => chart.level));
        byId('level-options').innerHTML = [...levels]
            .sort((a, b) => (a ?? Infinity) - (b ?? Infinity))
            .map(Fmt.level)
            .map(level => HtmlPresets.checkbox('level', level, `<span>${level}</span>`, 'level')).join('');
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
        for (const input of this.form.querySelectorAll('input[type=checkbox][name]')) {
            input.checked = previous.getAll(input.name).includes(input.value);
        }
        for (const picker of this.pickers) {
            picker.close();
            const selected = new Set(previous.getAll(picker.select.name));
            for (const option of picker.select.options) option.selected = selected.has(option.value);
        }
    }

    setChecks(id, name, songs) {
        const counts = new Map();
        for (const song of songs) {
            if (song[name]) counts.set(song[name], (counts.get(song[name]) ?? 0) + 1);
        }
        byId(id).innerHTML = [...counts].sort((a, b) => b[1] - a[1]).map(([value, count]) =>
            HtmlPresets.checkbox(name, value, `${Fmt.escape(value)}<small>${count}</small>`)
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
