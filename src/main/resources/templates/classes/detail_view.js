"use strict";

// Songs and patch changes share navigation, link copying and full-size PNG previews.
class DetailView {
    root = byId('details');
    toolbar = this.root.querySelector('.song-toolbar');
    back = byId('back-library');
    share = byId('share-song');
    field = byId('share-url');
    preview = byId('art-preview');
    previewImage = this.preview.querySelector('img');
    previewStatus = this.preview.querySelector('[role=status]');

    constructor() {
        this.share.addEventListener('click', () => this.copyLink());
        this.root.addEventListener('click', event => {
            const button = event.target.closest('.open-art');
            if (!button || button.disabled) return;
            const image = button.querySelector('img');
            if (!image) return;
            const title = button.closest('.patch-entry')?.querySelector('.track strong') ?? byId('song-title');
            this.previewImage.hidden = true;
            this.previewStatus.textContent = 'Loading artwork…';
            this.previewStatus.hidden = false;
            this.previewImage.alt = `${title.textContent} artwork`;
            // The browser's “Save image as” command should receive the original PNG.
            this.previewImage.src = button.dataset.original ?? image.src;
            this.preview.showModal();
        });
        this.preview.addEventListener('click', event => {
            if (event.target === this.preview) this.preview.close();
        });
        this.previewImage.addEventListener('load', () => {
            this.previewStatus.hidden = true;
            this.previewImage.hidden = false;
        });
        this.previewImage.addEventListener('error', () => {
            this.previewStatus.textContent = 'Artwork unavailable';
        });
    }

    show(back) {
        this.root.hidden = false;
        this.back.href = back ?? '/';
        this.back.querySelector('span').textContent = back?.startsWith('/patches/') ? 'Back to changes'
            : back?.startsWith('/songs/') ? 'Back to song' : 'Back to results';
        this.resetShare();
    }

    resetShare() {
        this.field.hidden = true;
        this.share.querySelector('span').textContent = 'Copy link';
    }

    async copyLink() {
        const label = this.share.querySelector('span');
        try {
            await navigator.clipboard.writeText(location.href);
            label.textContent = 'Copied';
            clearTimeout(this.copyTimer);
            this.copyTimer = setTimeout(() => label.textContent = 'Copy link', 1800);
        } catch {
            this.field.value = location.href;
            this.field.hidden = false;
            this.field.select();
        }
    }
}
