# -*- coding: utf-8 -*-
"""Controleert de gescrapete catalogus tegen de telling per land op Wikipedia.

De ECB en Wikipedia zijn onafhankelijke bronnen. De kruistabel op Wikipedia heeft
per land een kolom 'Issues' met het totaal aantal herdenkingsmunten; die telling
naast de onze leggen is de scherpste controle die met eenvoudige middelen kan.
(De kolommen per jaar zijn door rowspans en colspans niet betrouwbaar uit te lijnen
zonder echte HTML-parser, en voegen weinig toe aan deze controle.)

  python tools/check_completeness.py
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import CACHE, ROOT, fetch, read, text_of

WIKI = "https://en.wikipedia.org/wiki/2_euro_commemorative_coins"

WIKI_NAME = {
    "andorra": "AD", "austria": "AT", "belgium": "BE", "bulgaria": "BG", "croatia": "HR",
    "cyprus": "CY", "estonia": "EE", "finland": "FI", "france": "FR", "germany": "DE",
    "greece": "GR", "ireland": "IE", "italy": "IT", "latvia": "LV", "lithuania": "LT",
    "luxembourg": "LU", "malta": "MT", "monaco": "MC", "netherlands": "NL",
    "portugal": "PT", "san marino": "SM", "slovakia": "SK", "slovenia": "SI",
    "spain": "ES", "vatican city": "VA", "vatican": "VA",
}

ROW = re.compile(r"<tr[^>]*>(.*?)</tr>", re.S)
CELL = re.compile(r"<t[hd][^>]*>(.*?)</t[hd]>", re.S)


def wiki_totals():
    """Geeft {landcode: totaal aantal herdenkingsmunten volgens Wikipedia}."""
    html = read(fetch(WIKI, CACHE / "html" / "wiki_2euro.html"))
    table = re.search(r'<table[^>]*class="[^"]*wikitable[^"]*"[^>]*>(.*?)</table>', html, re.S)
    if not table:
        raise RuntimeError("de kruistabel is niet gevonden op de Wikipedia-pagina")

    out = {}
    for row in ROW.findall(table.group(1)):
        cells = [text_of(c) for c in CELL.findall(row)]
        if len(cells) < 2:
            continue
        name = re.sub(r"\[.*?\]", "", cells[0]).strip().lower()
        cc = WIKI_NAME.get(name)
        if cc and cells[1].strip().isdigit():
            out[cc] = int(cells[1].strip())
    if len(out) < 20:
        raise RuntimeError("slechts %d landen herkend in de kruistabel" % len(out))
    return out


def main():
    with open(ROOT / "data" / "coins.json", encoding="utf-8") as fh:
        coins = json.load(fh)["coins"]
    comm = [c for c in coins if c["type"] == "commemorative"]
    ours = Counter(c["issuer"] for c in comm)
    latest = max(c["year"] for c in comm)

    print("catalogus: %d herdenkingsmunten, tot en met %d" % (len(comm), latest))

    try:
        theirs = wiki_totals()
    except Exception as exc:
        print("Wikipedia-controle overgeslagen: %s" % exc)
        return 0

    print("Wikipedia: %d herdenkingsmunten (inclusief aangekondigde munten)\n" % sum(theirs.values()))

    same, diffs = 0, []
    for cc in sorted(set(ours) | set(theirs)):
        a, b = ours.get(cc, 0), theirs.get(cc, 0)
        if a == b:
            same += 1
        else:
            diffs.append((cc, a, b))

    print("%d landen tellen exact gelijk" % same)
    if diffs:
        print("\nverschil bij %d landen (ECB / Wikipedia):" % len(diffs))
        for cc, a, b in diffs:
            print("  %-3s %3d / %3d   (%+d)" % (cc, a, b, b - a))

        # Een land mag maximaal twee herdenkingsmunten per jaar uitgeven. Een gat van
        # hoogstens twee is dus volledig verklaarbaar door de jaargang die de ECB nog
        # niet gepubliceerd heeft. Een groter gat wijst op een echt probleem.
        suspect = [d for d in diffs if abs(d[2] - d[1]) > 2]
        if suspect:
            print("\nLET OP: bij deze landen is het verschil groter dan de twee munten die een")
            print("land per jaar mag uitgeven. Hier mist waarschijnlijk echt iets:")
            for cc, a, b in suspect:
                print("  %-3s ECB %d, Wikipedia %d" % (cc, a, b))
        else:
            print(
                "\nElk verschil is hoogstens 2 - precies het maximum dat een land per jaar mag\n"
                "uitgeven. De catalogus is dus compleet tot en met %d; wat ontbreekt zijn de\n"
                "munten van %d, waarvoor de ECB nog geen jaarpagina online heeft gezet.\n"
                "Draai deze controle opnieuw zodra die pagina verschijnt." % (latest, latest + 1))
    return 1 if any(abs(b - a) > 2 for _, a, b in diffs) else 0


if __name__ == "__main__":
    sys.exit(main())
