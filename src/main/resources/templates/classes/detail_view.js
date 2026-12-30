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
    gallery = [];

    constructor() {
        this.share.addEventListener('click', () => this.copyLink());
        this.root.addEventListener('click', event => {
            const button = event.target.closest('.open-art');
            if (button && !button.disabled) this.openArtwork(button);
        });
        this.preview.addEventListener('click', event => {
            const step = event.target.closest('[data-step]');
            if (step) this.moveArtwork(Number(step.dataset.step));
            if (event.target === this.preview) this.preview.close();
        });
        this.preview.addEventListener('keydown', event => {
            if (event.altKey || event.ctrlKey || event.metaKey || this.gallery.length < 2) return;
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            this.moveArtwork(event.key === 'ArrowLeft' ? -1 : 1);
        });
        let start;
        this.preview.addEventListener('touchstart', event => {
            start = event.touches.length === 1 && !(window.visualViewport?.scale > 1) ? event.touches[0] : null;
        }, {passive: true});
        this.preview.addEventListener('touchcancel', () => start = null);
        this.preview.addEventListener('touchend', event => {
            if (!start) return;
            const end = event.changedTouches[0];
            const dx = end.clientX - start.clientX;
            const dy = end.clientY - start.clientY;
            start = null;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) this.moveArtwork(dx < 0 ? 1 : -1);
        }, {passive: true});
        this.preview.addEventListener('close', () => {
            start = null;
            if (!this.preview.hasAttribute('open')) this.gallery = [];
        });
        this.previewImage.addEventListener('load', () => {
            this.previewStatus.hidden = true;
            this.previewImage.hidden = false;
        });
        this.previewImage.addEventListener('error', () => {
            this.previewImage.hidden = true;
            this.previewStatus.textContent = 'Artwork unavailable';
        });
    }

    openArtwork(button) {
        // The large song cover is already represented in the Artwork tab.
        if (button.closest('.detail-cover')) {
            const src = button.querySelector('img').src;
            const covers = this.root.querySelectorAll('.artwork-grid .open-art:enabled');
            button = [...covers].find(cover => cover.querySelector('img').src === src) ?? button;
        }
        // Patch notes span all matching songs; song history only compares a single replacement.
        const group = button.closest('#patch-list') ?? button.closest('.artwork-grid, .artwork-change');
        this.gallery = group ? [...group.querySelectorAll('.open-art:enabled')] : [button];
        this.artworkIndex = this.gallery.indexOf(button);
        for (const control of this.preview.querySelectorAll('[data-step]')) control.hidden = this.gallery.length < 2;
        this.previewImage.hidden = true;
        this.showArtwork();
        this.preview.showModal();
    }

    moveArtwork(step) {
        const count = this.gallery.length;
        if (count < 2) return;
        this.artworkIndex = (this.artworkIndex + step + count) % count;
        this.showArtwork();
    }

    showArtwork() {
        const button = this.gallery[this.artworkIndex];
        const title = button.closest('.patch-entry')?.querySelector('.track strong') ?? byId('song-title');
        this.previewStatus.textContent = 'Loading artwork…';
        this.previewStatus.hidden = false;
        this.previewImage.alt = `${title.textContent} artwork`;
        // The browser's “Save image as” command should receive the original PNG.
        this.previewImage.src = button.dataset.original ?? button.querySelector('img').src;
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
