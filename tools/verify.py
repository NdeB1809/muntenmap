# -*- coding: utf-8 -*-
"""Controleert of de app compleet en publiceerbaar is.

Draai dit voor elke publicatie. Geeft exitcode 1 als er iets mist.

  python tools/verify.py
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import ROOT

problems = []
notes = []


def check(condition, message):
    if not condition:
        problems.append(message)


def main():
    # -- catalogus
    with open(ROOT / "data" / "coins.json", encoding="utf-8") as fh:
        catalog = json.load(fh)
    coins = catalog["coins"]
    ids = [c["id"] for c in coins]

    check(len(ids) == len(set(ids)), "dubbele munt-ids in de catalogus")
    check(len(coins) == catalog["counts"]["total"], "counts.total klopt niet met het aantal munten")

    bad_id = [i for i in ids if not re.fullmatch(r"[a-z]{2}-(reg|\d{4})-[a-z0-9-]+", i)]
    check(not bad_id, "munt-ids met een afwijkende vorm: %s" % bad_id[:5])

    for field in ("issuer", "type", "title", "description", "yearLabel" if False else "year"):
        missing = [c["id"] for c in coins if not c.get(field)]
        check(not missing, "%d munten zonder %s: %s" % (len(missing), field, missing[:3]))

    # -- afbeeldingen
    no_photo, missing_img = [], []
    for c in coins:
        if not c.get("imageUrl"):
            no_photo.append(c["id"])
            continue
        for sub in ("thumb", "full"):
            p = ROOT / "img" / sub / (c["image"] + ".webp")
            if not p.exists() or p.stat().st_size == 0:
                missing_img.append("%s (%s)" % (c["id"], sub))
    check(not missing_img, "%d ontbrekende afbeeldingen: %s" % (len(missing_img), missing_img[:5]))
    if no_photo:
        notes.append("%d munten zonder ECB-foto (tonen 'afbeelding volgt'): %s"
                     % (len(no_photo), ", ".join(no_photo)))

    # -- vlaggen
    for iss in catalog["issuers"]:
        p = ROOT / "img" / "flag" / (iss["code"].lower() + ".svg")
        check(p.exists(), "vlag ontbreekt: %s" % p.name)

    # -- alles wat de service worker bij installatie ophaalt moet bestaan
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    shell = re.findall(r"^\s*'([^']+)',\s*$", sw, re.M)
    for rel in shell:
        if rel == "./":
            continue
        check((ROOT / rel).exists(), "service worker verwijst naar een ontbrekend bestand: %s" % rel)

    # -- iconen uit het manifest
    manifest = json.loads((ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))
    for icon in manifest["icons"]:
        check((ROOT / icon["src"]).exists(), "icoon ontbreekt: %s" % icon["src"])
    check((ROOT / "img" / "icon" / "apple-touch-icon.png").exists(), "apple-touch-icon ontbreekt")

    # -- js-modules die index.html en de views importeren
    for js in (ROOT / "js").rglob("*.js"):
        for imp in re.findall(r"from '(\./[^']+)'", js.read_text(encoding="utf-8")):
            check((js.parent / imp).resolve().exists(),
                  "%s importeert een ontbrekend bestand: %s" % (js.name, imp))

    # -- vertalingen
    untranslated = [c["id"] for c in coins if c["type"] == "commemorative" and not c.get("titleEn")]
    if untranslated:
        notes.append("%d herdenkingsmunten nog niet vertaald" % len(untranslated))

    english = re.compile(r"\b(quarter|half|varies|coins|Autumn|Spring|Summer|January|February|"
                         r"March|June|July|August|October)\b", re.I)
    leftover = [c["id"] for c in coins if english.search(c.get("issueDate") or "")
                or english.search(c.get("mintageText") or "")]
    check(not leftover, "%d munten met Engelse datum-/oplagetekst: %s" % (len(leftover), leftover[:3]))

    # -- omvang
    total = sum(p.stat().st_size for p in ROOT.rglob("*")
                if p.is_file() and "cache" not in p.parts and "__pycache__" not in p.parts
                and ".git" not in p.parts)

    print("munten:      %d (%d regulier, %d herdenking)"
          % (len(coins), catalog["counts"]["regular"], catalog["counts"]["commemorative"]))
    print("uitgevers:   %d" % len(catalog["issuers"]))
    print("afbeeldingen: %d paar (thumb + full)" % (len(coins) - len(no_photo)))
    print("omvang:      %.1f MB" % (total / 1e6))
    print("catalogus:   versie %s" % catalog["version"])
    for n in notes:
        print("\nlet op: " + n)

    if problems:
        print("\n%d PROBLEMEN:" % len(problems))
        for p in problems:
            print("  - " + p)
        return 1
    print("\nalles compleet - klaar om te publiceren")
    return 0


if __name__ == "__main__":
    sys.exit(main())
