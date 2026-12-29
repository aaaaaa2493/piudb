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

Copy `card/` and `card_big/` from `2493.ru-sources/src/main/resources/static/img/` directly into `artwork/`. Keep all directory and file names unchanged. The server reads covers on request, so updates require no restart. Browsers can cache a cover for up to 24 hours.

| Directory | Contents |
| --- | --- |
| `artwork/card/` | Thumbnails named as in the catalog. |
| `artwork/card_big/` | Default large covers with the same filenames. |
| `artwork/card_big/XX/`, `artwork/card_big/Phoenix/`, `artwork/card_big/Phoenix 2/` | Widescreen variants. |
| `artwork/avif_card/`, `artwork/avif_card_big/` | Optional AVIF thumbnails and large covers, mirroring `card_big/`. |

The PNG files define the available artwork. PIUDB selects the nearest widescreen variant on the patch's branch, then the default cover. The `legacy/` directory is ignored.

The browser prefers the matching AVIF for each size. If AVIF is unsupported, missing or fails to load, it uses the PNG from `card/` for thumbnails or `card_big/` for large covers. If no large cover exists, it uses the PNG thumbnail.

Adding or removing cover filenames updates the catalog on the next page load. Replacing an image at the same path uses the normal browser image cache.

### Generate AVIF copies

Install Python 3 and ImageMagick 7 with AVIF encoding support (`magick` on `PATH`). After adding or updating large PNGs, run from the project root:

```sh
python3 scripts/generate_avif.py
```

The script mirrors `artwork/card_big/` recursively, including mix subdirectories. Both sizes come directly from the PNG using quality 70, speed 5, 4:4:4 and sRGB:

- `artwork/avif_card_big/` keeps the original dimensions.
- `artwork/avif_card/` limits the width to 512 pixels, preserving the aspect ratio without cropping or enlarging.

The script skips existing files at least as new as their source. Use `--force` to rebuild everything, `--jobs 2` to limit parallel work, or `--artwork /path/to/artwork` to override `PIUDB_ARTWORK`. Keep the source PNGs alongside the generated files for fallback.

## Update the catalog

Replace `db/pumpout.db` and restart the application. At startup, PIUDB opens the database read-only, prepares `/api/catalog` and closes the SQLite connection. The game patch selected in the browser is independent of the database release.

The client checks the catalog ETag on page load. An unchanged catalog returns `304`. On HTTPS or localhost the browser can reopen the page and the last downloaded catalog offline. Covers load on demand and use the browser's HTTP cache.
