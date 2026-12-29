# PIUDB

Pump It Up song and chart browser. The browser downloads one catalog with all mixes and patches. Searching, filtering, sorting and switching patches run locally.

Open a song to see its charts, available patches, change history and cover artwork. Select a level to open the chart's appearance, difficulty and label history. **Copy link** preserves the song, patch and selected chart or tab, e.g. `/songs/872?patch=176&chart=6601`. Back or Escape returns to the library with its previous filters and scroll position.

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
| `artwork/card_big/XX/`, `artwork/card_big/Phoenix/`, `artwork/card_big/Phoenix 2/` | Widescreen variants. |
| `artwork/card/`, `artwork/avif_card/` | Matching PNG and AVIF thumbnails. |
| `artwork/avif_card_big/` | Full-size AVIF covers. |

The original PNGs define the available artwork. PIUDB selects the nearest widescreen variant on the patch's branch, then the default cover. If the only original for a filename is in a mix directory, PIUDB uses that file. The site ignores `legacy/`.

The browser prefers AVIF. If AVIF is unsupported, missing or fails to load, it uses the matching PNG for the same mix and size. If a PNG thumbnail has not been generated yet, the server serves its original PNG.

Enlarging artwork on a song page loads the PNG directly so the browser can save the original file. The Thumbnail entry opens the thumbnail PNG.

Adding or removing cover filenames updates the catalog on the next page load. Replacing an image at the same path uses the normal browser image cache.

### Generate covers and thumbnails

Install Python 3 and ImageMagick 7 with AVIF encoding support (`magick` on `PATH`). After adding or updating large PNGs, run from the project root:

```sh
python3 scripts/generate_avif.py
```

All three output directories mirror `artwork/card_big/` recursively, including mix subdirectories. Each original PNG supplies the full-size AVIF and a single Lanczos resize for both thumbnails. Thumbnails keep the aspect ratio and have a maximum width of 512 pixels, without cropping or upscaling. AVIF uses quality 70, speed 5, 4:4:4 and sRGB.

The script skips each output at least as new as its source. Use `--force` to rebuild everything, `--jobs 2` to limit parallel work, or `--artwork /path/to/artwork` to override `PIUDB_ARTWORK`. Keep the source PNGs alongside the generated files.

## Update the catalog

Replace `db/pumpout.db` and restart the application. At startup, PIUDB opens the database read-only, prepares `/api/catalog` and closes the SQLite connection. The game patch selected in the browser is independent of the database release.

The client checks the catalog ETag on page load. An unchanged catalog returns `304`. On HTTPS or localhost the browser can reopen the page and the last downloaded catalog offline. Covers load on demand and use the browser's HTTP cache.
