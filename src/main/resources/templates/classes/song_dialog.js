"use strict";

class SongDialog {
    dialog = byId('song-dialog');

    constructor() {
        this.dialog.addEventListener('click', event => {
            if (event.target === this.dialog) this.dialog.close();
        });
        this.dialog.addEventListener('close', () => byId('song-details').replaceChildren());
    }

    open({song, chart, charts}, version, mix) {
        const matches = new Set(charts);
        const titles = song.titles.filter(title => title !== song.title);
        const properties = [song.cut, song.category, ...song.labels, song.identifier].filter(Boolean);
        byId('song-details').innerHTML = `
            <div class="detail-cover">${HtmlPresets.artwork(song, true)}</div>
            <div class="detail-body">
                <div class="detail-version">${Fmt.escape(mix.name)} · ${Fmt.escape(Fmt.patch(version))}</div>
                <h2 id="song-title">${Fmt.escape(song.title)}</h2>
                ${titles.length ? `<div class="muted">${Fmt.escape(titles.join(' / '))}</div>` : ''}
                <div class="detail-artist">${Fmt.escape(song.artist)}</div>
                <div class="metadata">
                    ${HtmlPresets.bpm(song)}
                    ${properties.map(text => `<span>${Fmt.escape(text)}</span>`).join('')}
                </div>
                <h3>Charts <span class="muted">${song.charts.length}</span></h3>
                ${song.charts.map(item => this.chartRow(item, matches.has(item))).join('')}
            </div>`;
        this.dialog.showModal();
        this.dialog.scrollTop = 0;
        if (chart) this.dialog.querySelector('.match')?.scrollIntoView({block: 'nearest'});
    }

    chartRow(chart, matched) {
        return `<div class="detail-chart ${matched ? 'match' : ''}">
                    ${HtmlPresets.rating(chart)}
                    <span>${Fmt.escape(chart.stepmaker || 'Unknown stepmaker')}</span>
                    <small>${Fmt.escape(chart.labels.join(' · '))}</small>
                </div>`;
    }
}
