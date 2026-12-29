"use strict";

if (!CSS.supports('selector(:has(*))')) {
    const scrollLock = new MutationObserver(() => {
        document.body.classList.toggle('dialog-open', !!document.querySelector('dialog[open]'));
    });
    for (const dialog of document.querySelectorAll('dialog')) {
        scrollLock.observe(dialog, {attributeFilter: ['open']});
    }

    // Older engines accept gap for grids but ignore it in flex layouts.
    const flex = document.createElement('div');
    flex.style.cssText = 'position:absolute;display:flex;flex-direction:column;row-gap:1px';
    flex.append(document.createElement('div'), document.createElement('div'));
    document.body.append(flex);
    if (!flex.offsetHeight) document.documentElement.classList.add('no-flex-gap');
    flex.remove();
}

// The filter panel and artwork preview are the only dialogs on the page.
for (const dialog of document.querySelectorAll('dialog')) {
    if (dialog.showModal) continue;

    const layer = document.createElement('div');
    layer.className = 'dialog-layer';
    layer.hidden = true;
    dialog.before(layer);
    layer.append(dialog);
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');

    let previousFocus;
    const controls = () => [...dialog.querySelectorAll('button:enabled, input:enabled, select:enabled')]
        .filter(control => control.getClientRects().length);
    const onKey = event => {
        if (event.defaultPrevented) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            dialog.close();
        } else if (event.key === 'Tab') {
            const items = controls();
            const first = items[0];
            const last = items[items.length - 1];
            if (!dialog.contains(event.target) || event.target === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        }
    };
    dialog.showModal = () => {
        if (dialog.hasAttribute('open')) return;
        previousFocus = document.activeElement;
        dialog.setAttribute('open', '');
        layer.hidden = false;
        document.addEventListener('keydown', onKey);
        controls()[0].focus();
    };
    dialog.close = () => {
        if (!dialog.hasAttribute('open')) return;
        document.removeEventListener('keydown', onKey);
        dialog.removeAttribute('open');
        layer.hidden = true;
        previousFocus.focus({preventScroll: true});
        dialog.dispatchEvent(new Event('close'));
    };
    dialog.addEventListener('submit', event => {
        if (event.target.getAttribute('method') !== 'dialog') return;
        event.preventDefault();
        dialog.close();
    });
    layer.addEventListener('click', event => {
        if (event.target === layer) dialog.click();
    });
}
