# -*- coding: utf-8 -*-
"""Zet de gedownloade ECB-muntafbeeldingen om naar WebP in twee maten.

  python tools/build_images.py --urls     schrijft cache/image_urls.tsv
  powershell tools/download_images.ps1    downloadt alles naar cache/img/
  python tools/build_images.py            maakt img/thumb/ en img/full/

thumb = 240 px, voor de rasters in de app (wordt volledig offline gecachet)
full  = 720 px (of de oorspronkelijke maat als die kleiner is), voor het detailscherm
"""
import argparse
import json
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import CACHE, ROOT

THUMB, FULL = 240, 720
THUMB_Q, FULL_Q = 82, 88


def catalog():
    with open(ROOT / "data" / "coins.json", encoding="utf-8") as fh:
        return json.load(fh)["coins"]


def write_urls():
    rows = ["%s\t%s" % (c["id"], c["imageUrl"]) for c in catalog() if c.get("imageUrl")]
    dest = CACHE / "image_urls.tsv"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text("\n".join(rows), encoding="utf-8")
    print("%d URL's geschreven naar %s" % (len(rows), dest.relative_to(ROOT)))


def convert(src: Path, dest: Path, size: int, quality: int):
    with Image.open(src) as im:
        im = im.convert("RGB")
        if max(im.size) > size:
            im.thumbnail((size, size), Image.LANCZOS)
        dest.parent.mkdir(parents=True, exist_ok=True)
        im.save(dest, "WEBP", quality=quality, method=6)


def build():
    coins = catalog()
    src_dir = CACHE / "img"
    by_stem = {p.stem: p for p in src_dir.iterdir() if p.is_file()} if src_dir.exists() else {}

    made, missing, failed, none_at_source = 0, [], [], []
    for c in coins:
        if not c.get("imageUrl"):
            none_at_source.append(c["id"])       # ECB heeft nog geen foto vrijgegeven
            continue
        src = by_stem.get(c["id"])
        if src is None:
            missing.append(c["id"])
            continue
        try:
            convert(src, ROOT / "img" / "thumb" / (c["id"] + ".webp"), THUMB, THUMB_Q)
            convert(src, ROOT / "img" / "full" / (c["id"] + ".webp"), FULL, FULL_Q)
            made += 1
        except Exception as exc:                       # kapotte of lege download
            failed.append("%s (%s)" % (c["id"], exc))

    def total(sub):
        return sum(p.stat().st_size for p in (ROOT / "img" / sub).glob("*.webp"))

    print("omgezet: %d van %d munten" % (made, len(coins)))
    print("thumb: %.1f MB   full: %.1f MB" % (total("thumb") / 1e6, total("full") / 1e6))
    if none_at_source:
        print("geen foto bij de ECB (%d): %s" % (len(none_at_source), ", ".join(none_at_source)))
    if missing:
        print("NIET GEDOWNLOAD (%d): %s" % (len(missing), ", ".join(missing[:15])))
    if failed:
        print("MISLUKT (%d): %s" % (len(failed), "; ".join(failed[:15])))
    return 1 if (missing or failed) else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--urls", action="store_true", help="alleen de URL-lijst schrijven")
    args = ap.parse_args()
    if args.urls:
        write_urls()
    else:
        sys.exit(build())
