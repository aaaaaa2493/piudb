# PIUDB

Pump It Up song and chart browser. The browser downloads one catalog with all mixes and patches. Searching, filtering, sorting and switching patches run locally.

Open a song to see its charts, available patches, change history and cover artwork. Select a level to open the chart's appearance, difficulty and label history. The link icon copies the song URL, e.g. `/songs/872`. Back or Escape returns to the library with its previous filters and scroll position.

Copy the browser address to share the current page with pinned songs. In the library, the address also preserves the search query, filters, sorting and display mode.

## Run locally

Use Java 25 and Gradle 9. Download the [latest PumpOut SQLite release](https://github.com/aaaaaa2493/pumpout-db-updates/releases/latest) and save it as `db/pumpout.db` in the project root. Copy the optional `artwork/` directory alongside `db/`. Run `./gradlew bootRun` (or `gradle bootRun` if the wrapper is unavailable), then open `http://localhost:8080`.

Running `PiudbApplication` from the IDE or `bootRun` in the project root defaults to the `dev` profile. Save changes in `src/main/resources/templates` (HTML and JavaScript) or `src/main/resources/static` (CSS and assets) and refresh the browser. The page and static files bypass caching, and the offline service worker is disabled. The catalog and song covers keep their own cache policies. The packaged JAR uses the normal production behavior by default.

## Deploy

Build with `./gradlew bootJar`. The database and artwork stay outside Git and the JAR. Copy `build/libs/piudb-0.0.1-SNAPSHOT.jar` to the server as `piudb.jar` and upload the data separately:

```text
piudb/
    piudb.jar
    db/pumpout.db
    artwork/
        card/
        card_big/
        card_big_new/    (optional)
        avif_card/
        avif_card_big/
```

Run `java -jar piudb.jar` from that directory. The default paths are relative to the working directory. To store data elsewhere, set these environment variables:

| Variable | Contents |
| --- | --- |
| `PIUDB_DATABASE` | Required SQLite file. Defaults to `./db/pumpout.db`. |
| `PIUDB_ARTWORK` | Optional cover directory. Defaults to `./artwork`. |

## Cover artwork

Copy `card_big/` from `2493.ru-sources/src/main/resources/static/img/` directly into `artwork/` and run the generator below. Keep all directory and file names unchanged. The server reads covers on request, so updates require no restart. Browsers can cache a cover for up to 24 hours.

| Directory | Contents |
| --- | --- |
| `artwork/card_big/` | Original PNG covers named as in the catalog. |
| `artwork/card_big_new/` | Optional additional originals, with the same directory structure. |
| `artwork/card_big/XX/`, `artwork/card_big/Phoenix/`, `artwork/card_big/Phoenix 2/` | Widescreen variants. |
| `artwork/card_big/Phoenix/1.x/`, `artwork/card_big/Phoenix/2.x/` | Covers introduced in Phoenix v1.x or v2.x. |
| `artwork/card/`, `artwork/avif_card/` | Matching PNG and AVIF thumbnails. |
| `artwork/avif_card_big/` | Full-size AVIF covers. |

The server and generator read `card_big/` and `card_big_new/` together. If both contain a PNG at the same relative path, `card_big_new/` takes priority. Neither directory needs to be moved or merged.

At startup the server combines the PNG folders and SQLite card assignments in memory. Each image in `/api/catalog` has its own `cards` entry and history. Replacements use the same `DELETE` and `INSERT` operations as database records. If the song is absent, its artwork changes when it returns. The SQLite file stays read-only.

PIUDB selects the latest cover on the patch's branch, then the default cover. A lone mix-wide original can also supply artwork on other branches. The site ignores `legacy/`.

For example, `Phoenix/1.x/275.png` applies from v1.00.1 and `Phoenix/2.x/275.png` replaces it from v2.00.0. Use `Phoenix/` for covers shared across the mix. A series-specific cover takes precedence when both start in the same patch. `Phoenix 2/` is a separate mix and inherits the latest Phoenix cover until it supplies its own.

The browser prefers AVIF. If AVIF is unsupported, missing or fails to load, it uses the matching PNG for the same mix and size. If a PNG thumbnail has not been generated yet, the server serves its original PNG.

Enlarging artwork on a song page loads the PNG directly so the browser can save the original file. The Thumbnail entry opens the thumbnail PNG.

Adding or removing cover filenames updates the catalog on the next page load. Replacing an image at the same path uses the normal browser image cache.

### Generate covers and thumbnails

Install Python 3 and ImageMagick 7 with AVIF encoding support (`magick` on `PATH`). After adding or updating large PNGs, run from the project root:

```sh
python3 scripts/generate_avif.py
```

All three output directories mirror the combined original paths, including mix and series subdirectories. Each original PNG supplies the full-size AVIF and a single Lanczos resize for both thumbnails. Thumbnails keep the aspect ratio and have a maximum width of 512 pixels, without cropping or upscaling. AVIF uses quality 70, speed 5, 4:4:4 and sRGB.

The script skips each output at least as new as its source. Use `--force` to rebuild everything when switching to an older source at the same path, `--jobs 2` to limit parallel work, or `--artwork /path/to/artwork` to override `PIUDB_ARTWORK`. Keep the source PNGs alongside the generated files.

## Update the catalog

Replace `db/pumpout.db` and restart the application. At startup, PIUDB opens the database read-only, prepares `/api/catalog` and closes the SQLite connection. The game patch selected in the browser is independent of the database release.

The client checks the catalog ETag on page load. An unchanged catalog returns `304`. On HTTPS or localhost the browser can reopen the page and the last downloaded catalog offline. Covers load on demand and use the browser's HTTP cache.
