"use strict";

class CatalogStore {
    static async load() {
        const url = "/api/catalog";
        let cache, saved;
        try {
            cache = await caches.open("piudb-catalog");
            saved = await cache.match(url);
        } catch {
            // Only the HTTP cache may be available on plain HTTP or in private mode.
            cache = null;
        }

        const etag = saved?.headers.get("ETag");
        const options = {cache: cache ? "no-store" : "no-cache"};
        if (etag) options.headers = {"If-None-Match": etag};

        try {
            const response = await fetch(url, options);
            if (response.status === 304 && saved) {
                return {data: await saved.json(), offline: false};
            }

            const data = await this.#read(cache ? response.clone() : response);
            if (cache) {
                // A failed write (e.g. quota exceeded) must not discard fresh data.
                await cache.put(url, response).catch(() => {});
            }
            return {data, offline: false};
        } catch (error) {
            if (!cache) {
                saved = await fetch(url, {cache: "only-if-cached", mode: "same-origin"}).catch(() => null);
            }
            if (!saved?.ok) throw error;
            return {data: await this.#read(saved), offline: true};
        }
    }

    static async #read(response) {
        if (!response.ok) throw new Error(`Catalog: HTTP ${response.status}`);
        const data = await response.json();
        if (!["mixes", "versions", "modes", "songs"].every(key => Array.isArray(data?.[key]))) {
            throw new Error("Invalid catalog");
        }
        return data;
    }
}
