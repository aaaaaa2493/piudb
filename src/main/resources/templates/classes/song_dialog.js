"use strict";

class SongDialog {
    dialog = byId('song-dialog');
    details = byId('song-details');
    link = byId('random-link');

    constructor() {
        this.dialog.addEventListener('click', event => {
            if (event.target === this.dialog) this.close();
        });
        this.dialog.addEventListener('close', () => {
            if (this.dialog.hasAttribute('open')) return;
            this.details.textContent = '';
            this.link.removeAttribute('href');
            this.match = null;
        });
    }

    open(match, release) {
        const {song, chart, charts, other} = match;
        this.match = match;
        this.link.href = Fmt.songUrl(song.id, release.version.id, chart?.id);

        const titles = [...new Set(song.titles)].filter(title => title !== song.title);
        const properties = [song.cut, song.category, ...song.labels, song.identifier].filter(Boolean);
        const item = chart ?? song;
        const version = item.other && item.lastSeen
            ? `Last seen in ${SongPresets.release(item.lastSeen)}`
            : other ? 'Other versions' : SongPresets.release(release);
        const chartLabels = chart?.labels.filter(label => !song.labels.includes(label));
        const preview = chart ? `<div class="preview-chart">
                    ${HtmlPresets.chartInfo(chart)}
                    ${chartLabels.length ? `<span class="chart-labels">${SongPresets.labels(chartLabels)}</span>` : ''}
                </div>` : HtmlPresets.ratings(charts);
        this.details.innerHTML = `
            ${HtmlPresets.artwork(song.artwork, true)}
            <div class="preview-body">
                <div class="preview-version">${Icons.svg('layers')}${version}</div>
                <h2 id="random-title">${Fmt.escape(song.title)}</h2>
                ${titles.length ? `<div class="muted">${Fmt.escape(titles.join(' / '))}</div>` : ''}
                <div class="preview-artist">${Fmt.escape(song.artist)}</div>
                ${SongPresets.visuals(song)}
                <div class="preview-meta">${HtmlPresets.bpm(song)}${SongPresets.labels(properties)}</div>
                ${preview}
            </div>`;
        this.dialog.showModal();
        this.details.scrollTop = 0;
    }

    close() {
        this.dialog.close();
    }
}
