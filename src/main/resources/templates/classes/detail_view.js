"use strict";

// Songs and patch changes share navigation and full-size PNG previews.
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

    show(back, songId) {
        this.root.hidden = false;
        this.back.href = back ?? '/';
        this.back.querySelector('span').textContent = back?.startsWith('/patches/') ? 'Back to changes'
            : back?.startsWith('/songs/') ? 'Back to song' : 'Back to results';
        this.share.hidden = !songId;
        this.field.hidden = true;
        this.field.value = songId ? location.origin + Fmt.songUrl(songId) : '';
        this.setCopied(false);
    }

    setCopied(copied) {
        clearTimeout(this.copyTimer);
        this.share.classList.toggle('copied', copied);
        this.share.querySelector('.icon').outerHTML = Icons.svg(copied ? 'check' : 'link');
        this.share.title = copied ? 'Copied' : 'Copy song link';
        this.share.querySelector('span').textContent = this.share.title;
        if (copied) this.copyTimer = setTimeout(() => this.setCopied(false), 1800);
    }

    async copyLink() {
        const url = this.field.value;
        if (!url) return;
        try {
            await navigator.clipboard.writeText(url);
            if (this.field.value === url) this.setCopied(true);
        } catch {
            if (this.field.value !== url) return;
            this.field.hidden = false;
            this.field.select();
        }
    }
}
