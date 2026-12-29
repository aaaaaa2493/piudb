#!/usr/bin/env python3
"""Generate full-size artwork and thumbnails from the large PNG covers."""

import argparse
import os
import shutil
import subprocess
import sys
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory


DEFAULT_ARTWORK = Path(__file__).resolve().parents[1] / "artwork"
PRESET = [
    "-alpha", "OffIfOpaque",
    # Keep the source RGB values and explicitly signal full-range sRGB.
    "-strip", "-set", "colorspace", "sRGB", "-depth", "8",
    "-define", "heic:cicp=1/13/6/1",
    "-define", "heic:chroma=444",
    "-define", "heic:speed=5",
    "-quality", "70",
]


def current(path, modified):
    try:
        info = path.stat()
    except FileNotFoundError:
        return False
    return info.st_size > 0 and info.st_mtime_ns >= modified


def fix_png_window(source, destination):
    """Some older PNGs declare a smaller zlib window than their data requires."""
    data = bytearray(source.read_bytes())
    offset = 8  # PNG signature
    while offset + 12 <= len(data):
        length = int.from_bytes(data[offset:offset + 4], "big")
        start = offset + 4
        end = start + 4 + length
        if data[start:start + 4] == b"IDAT":
            crc = int.from_bytes(data[end:end + 4], "big")
            if length < 2 or zlib.crc32(data[start:end]) != crc:
                break
            # Use the standard 32 KiB window, keeping the compressed pixels intact.
            data[start + 4:start + 6] = b"\x78\x9c"
            data[end:end + 4] = zlib.crc32(data[start:end]).to_bytes(4, "big")
            destination.write_bytes(data)
            return
        offset = end + 4
    raise ValueError(f"Invalid PNG data: {source}")


def generate(artwork, source, force):
    relative = source.relative_to(artwork / "card_big").with_suffix(".avif")
    large = artwork / "avif_card_big" / relative
    thumbnail = artwork / "avif_card" / relative
    modified = source.stat().st_mtime_ns
    make_large = force or not current(large, modified)
    make_thumbnail = force or not current(thumbnail, modified)
    if not make_large and not make_thumbnail:
        return 0, 0

    # Stage on the same filesystem so interrupted writes never replace a good file.
    with TemporaryDirectory(dir=artwork, prefix=".avif-") as directory:
        big = Path(directory) / "big.avif"
        small = Path(directory) / "small.avif"
        command = ["magick", source, *PRESET]
        if make_large:
            # +write saves a copy, leaving the decoded PNG for the resize.
            command.extend(["+write", big] if make_thumbnail else [big])
        if make_thumbnail:
            command.extend(["-filter", "Lanczos", "-resize", "512x>", "-depth", "8", small])
        result = subprocess.run(command, stderr=subprocess.PIPE)
        if result.returncode and b"invalid distance too far back" in result.stderr:
            command[1] = Path(directory) / "input.png"
            fix_png_window(source, command[1])
            result = subprocess.run(command, stderr=subprocess.PIPE)
        if result.returncode:
            raise RuntimeError(f"{source}: {result.stderr.decode(errors='replace').strip()}")
        if make_large:
            large.parent.mkdir(parents=True, exist_ok=True)
            big.replace(large)
        if make_thumbnail:
            thumbnail.parent.mkdir(parents=True, exist_ok=True)
            small.replace(thumbnail)
    return int(make_large), int(make_thumbnail)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artwork", type=Path, default=Path(os.getenv("PIUDB_ARTWORK", DEFAULT_ARTWORK)),
                        help="Directory containing card_big (default: PIUDB_ARTWORK or project artwork/)")
    parser.add_argument("--force", action="store_true", help="Regenerate all sizes, including up-to-date files")
    parser.add_argument("--jobs", type=int, default=min(6, os.cpu_count() or 1), help="Parallel conversions")
    args = parser.parse_args()
    artwork = args.artwork.resolve()
    source_dir = artwork / "card_big"
    if not source_dir.is_dir():
        parser.error(f"Missing directory: {source_dir}")
    if not shutil.which("magick"):
        parser.error("ImageMagick 7 with AVIF support is required (magick).")
    if args.jobs < 1:
        parser.error("--jobs must be positive.")

    sources = sorted(p for p in source_dir.rglob("*.png") if p.is_file() and not p.is_symlink())
    print(f"Found {len(sources)} PNG covers in {source_dir}", flush=True)
    os.environ["MAGICK_THREAD_LIMIT"] = "1"
    os.environ["OMP_NUM_THREADS"] = "1"

    def convert(source):
        try:
            return generate(artwork, source, args.force)
        except (OSError, RuntimeError, ValueError) as error:
            print(error, file=sys.stderr)
            return None

    large = thumbnails = failed = 0
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        for index, result in enumerate(pool.map(convert, sources), 1):
            if result is None:
                failed += 1
                continue
            big, small = result
            large += big
            thumbnails += small
            if index % 100 == 0 and (large or thumbnails):
                print(f"{index}/{len(sources)} covers processed", flush=True)
    print(f"Generated {large} large covers and {thumbnails} thumbnails.")
    if failed:
        raise SystemExit(f"Failed to convert {failed} covers.")


if __name__ == "__main__":
    main()
