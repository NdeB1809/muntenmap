# -*- coding: utf-8 -*-
"""Beheert de Nederlandse vertalingen van de ECB-teksten.

De Engelse tekst van de ECB blijft de bron: die wordt bij elke scrape opnieuw
opgehaald. De vertalingen staan er los naast in data/nl/*.json.

Sleutel is een vingerafdruk van de brontekst, niet het munt-id. Dat heeft twee
voordelen: de vijf gezamenlijke uitgiftes delen dezelfde tekst over 13 tot 19
landen en hoeven dus maar een keer vertaald te worden, en als de ECB een tekst
wijzigt verandert de vingerafdruk vanzelf mee - de oude vertaling wordt dan niet
meer toegepast en verschijnt weer in de lijst met werk.

  python tools/translations.py status        hoeveel is er vertaald
  python tools/translations.py next 40       volgende 40 onvertaalde teksten
"""
import hashlib
import json
import sys
from collections import Counter, OrderedDict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import ROOT, write_json

NL_DIR = ROOT / "data" / "nl"


def fingerprint(coin) -> str:
    raw = (coin["title"] + "␟" + coin["description"]).encode("utf-8")
    return hashlib.sha1(raw).hexdigest()[:12]


def source_coins():
    with open(ROOT / "data" / "commemorative.json", encoding="utf-8") as fh:
        return json.load(fh)


def load_all():
    """Alle vertaalbestanden samengevoegd tot {vingerafdruk: {title, description}}."""
    out = {}
    if not NL_DIR.exists():
        return out
    for path in sorted(NL_DIR.glob("*.json")):
        with open(path, encoding="utf-8") as fh:
            for fp, entry in json.load(fh).items():
                out[fp] = entry
    return out


def unique_texts():
    """{vingerafdruk: (voorbeeldmunt, aantal munten met deze tekst)}, op jaar gesorteerd."""
    coins = source_coins()
    counts = Counter(fingerprint(c) for c in coins)
    first = OrderedDict()
    for c in sorted(coins, key=lambda c: (c["year"], c["issuer"], c["title"])):
        fp = fingerprint(c)
        if fp not in first:
            first[fp] = (c, counts[fp])
    return first


def cmd_status():
    texts = unique_texts()
    tr = load_all()
    done = [fp for fp in texts if fp in tr]
    todo = [fp for fp in texts if fp not in tr]
    coins = source_coins()
    covered = sum(1 for c in coins if fingerprint(c) in tr)

    print("teksten vertaald: %3d van %d" % (len(done), len(texts)))
    print("munten gedekt:    %3d van %d  (%.0f%%)" % (covered, len(coins), 100 * covered / len(coins)))
    if todo:
        by_year = Counter(texts[fp][0]["year"] for fp in todo)
        print("nog te doen per jaar: " + ", ".join("%d:%d" % kv for kv in sorted(by_year.items())))
        words = sum(len(texts[fp][0]["description"].split()) for fp in todo)
        print("resterend: ongeveer %d woorden" % words)
    orphan = [fp for fp in tr if fp not in texts]
    if orphan:
        print("%d vertalingen horen bij geen enkele huidige ECB-tekst meer "
              "(tekst gewijzigd of munt verdwenen)" % len(orphan))
    return 0


def cmd_next(n):
    texts = unique_texts()
    tr = load_all()
    todo = [fp for fp in texts if fp not in tr][:n]
    payload = []
    for fp in todo:
        coin, count = texts[fp]
        payload.append({
            "fp": fp,
            "landen": count,
            "id": coin["id"],
            "year": coin["year"],
            "title": coin["title"],
            "description": coin["description"],
        })
    dest = ROOT / "cache" / "next_batch.json"
    write_json(dest, payload)
    print("%d teksten klaargezet (%d woorden) in %s"
          % (len(payload), sum(len(p["description"].split()) for p in payload), dest.relative_to(ROOT)))
    return 0


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    if cmd == "status":
        sys.exit(cmd_status())
    if cmd == "next":
        sys.exit(cmd_next(int(sys.argv[2]) if len(sys.argv) > 2 else 40))
    sys.exit("onbekend commando: %s" % cmd)
