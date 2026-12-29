"use strict";

class PatchPresets {
    static entry({song, events, charts, operation}, catalog, version) {
        const event = item => SongPresets.event(item, catalog.mixById);
        const status = events.filter(item => item.type === 'Appearance').map(event).join('');
        const info = events.filter(item => item.type !== 'Appearance').map(event).join('');
        const debut = operation === 'INSERT' || operation === 'CROSS';
        const metadata = info && debut && charts.length
            ? `<details><summary>Song details ${Icons.svg('chevron')}</summary>${info}</details>` : info;
        return `<section class="patch-entry" data-song="${song.id}">
                    <a class="patch-song" href="${Fmt.songUrl(song.id)}" data-patch="${version.id}">
                        ${HtmlPresets.artwork(song.artwork)}
                        ${HtmlPresets.songInfo(song, song.cut === 'Arcade' ? '' : `<small>${Fmt.escape(song.cut)}</small>`)}
                    </a>
                    <div class="timeline-entry">
                        ${status}${charts.map(row => SongPresets.chartEvent(row, song.id)).join('')}${metadata}
                    </div>
                </section>`;
    }

    static counts(items) {
        const charts = new Set();
        for (const item of items) {
            for (const group of item.charts) {
                for (const chart of group.charts) charts.add(chart.id);
            }
        }
        const songs = `${Fmt.number.format(items.length)} ${items.length === 1 ? 'song' : 'songs'}`;
        return `${songs} · ${Fmt.number.format(charts.size)} ${charts.size === 1 ? 'chart' : 'charts'}`;
    }
}
