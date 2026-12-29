"use strict";

const shell = ["/", "/css/style.css", "/css/song.css", "/img/logo.svg", "/fonts/inter.woff2",
    "/fonts/space-grotesk.woff2", "/fonts/noto-sans-kr.woff2"];
const cacheName = "piudb-shell";

self.addEventListener("install", event => {
    // Keep the page available even if an individual asset (e.g. the icon) fails.
    event.waitUntil(caches.open(cacheName).then(cache =>
        Promise.allSettled(shell.map(path => cache.add(path)))
    ));
});

self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);
    const path = /^\/(songs|patches)\/\d+$/.test(url.pathname) ? "/" : url.pathname;
    if (request.method === "GET" && url.origin === self.location.origin && shell.includes(path)) {
        event.respondWith(load(request, path));
    }
});

async function load(request, path) {
    let response;
    try {
        response = await fetch(request);
    } catch (error) {
        const saved = await caches.match(path, {cacheName});
        if (saved) return saved;
        throw error;
    }
    if (response.status >= 500) {
        return (await caches.match(path, {cacheName})) ?? response;
    }
    if (response.ok && !response.headers.get("Cache-Control")?.includes("no-store")) {
        try {
            const cache = await caches.open(cacheName);
            await cache.put(path, response.clone());
        } catch {
            // Storage is optional when the network is available.
        }
    }
    return response;
}
