# -*- coding: utf-8 -*-
"""Voegt data/regular.json en data/commemorative.json samen tot data/coins.json.

Dit is het bestand dat de app inleest. Draai eerst scrape_comm.py,
scrape_regular.py en build_regular.py.
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import ROOT, write_json
from translations import fingerprint

# landcode -> (Nederlandse naam, jaar waarin het land de euro als contant geld kreeg)
ISSUERS = [
    ("AD", "Andorra", 2014),
    ("BE", "België", 2002),
    ("BG", "Bulgarije", 2026),
    ("CY", "Cyprus", 2008),
    ("DE", "Duitsland", 2002),
    ("EE", "Estland", 2011),
    ("FI", "Finland", 2002),
    ("FR", "Frankrijk", 2002),
    ("GR", "Griekenland", 2002),
    ("HR", "Kroatië", 2023),
    ("IE", "Ierland", 2002),
    ("IT", "Italië", 2002),
    ("LT", "Litouwen", 2015),
    ("LU", "Luxemburg", 2002),
    ("LV", "Letland", 2014),
    ("MC", "Monaco", 2002),
    ("MT", "Malta", 2008),
    ("NL", "Nederland", 2002),
    ("AT", "Oostenrijk", 2002),
    ("PT", "Portugal", 2002),
    ("SI", "Slovenië", 2007),
    ("SK", "Slowakije", 2009),
    ("SM", "San Marino", 2002),
    ("ES", "Spanje", 2002),
    ("VA", "Vaticaanstad", 2002),
]

# Het album staat op Nederlandse landnaam, niet op landcode.
ISSUERS.sort(key=lambda row: row[1])

JOINT_NAMES = {
    "verdrag-van-rome-2007": "50 jaar Verdrag van Rome",
    "emu-10-jaar-2009": "10 jaar Economische en Monetaire Unie",
    "10-jaar-eurogeld-2012": "10 jaar euromunten en -biljetten",
    "30-jaar-eu-vlag-2015": "30 jaar Europese vlag",
    "35-jaar-erasmus-2022": "35 jaar Erasmusprogramma",
}


def load(name):
    with open(ROOT / "data" / name, encoding="utf-8") as fh:
        return json.load(fh)


# De ECB schrijft uitgiftedata en oplageteksten in een klein, vast vocabulaire.
# Woord-voor-woord vertalen is hier veilig; langste uitdrukkingen eerst.
DATE_WORDS = [
    ("varies from country to country", "verschilt per land"),
    ("for all euro area countries except", "voor alle eurolanden behalve"),
    ("first half of", "eerste helft van"), ("second half of", "tweede helft van"),
    ("1st half of", "eerste helft van"), ("2nd half of", "tweede helft van"),
    ("first half", "eerste helft van"), ("second half", "tweede helft van"),
    ("1st half", "eerste helft van"), ("2nd half", "tweede helft van"),
    ("first quarter of", "eerste kwartaal van"), ("second quarter of", "tweede kwartaal van"),
    ("third quarter of", "derde kwartaal van"), ("fourth quarter of", "vierde kwartaal van"),
    ("last quarter of", "laatste kwartaal van"),
    ("first quarter", "eerste kwartaal van"), ("second quarter", "tweede kwartaal van"),
    ("third quarter", "derde kwartaal van"), ("fourth quarter", "vierde kwartaal van"),
    ("last quarter", "laatste kwartaal van"),
    ("1st quarter", "eerste kwartaal van"), ("2nd quarter", "tweede kwartaal van"),
    ("3rd quarter", "derde kwartaal van"), ("4th quarter", "vierde kwartaal van"),
    ("beginning of", "begin"), ("end of", "eind"), ("mid", "medio"),
    ("january", "januari"), ("february", "februari"), ("march", "maart"),
    ("april", "april"), ("may", "mei"), ("june", "juni"), ("july", "juli"),
    ("august", "augustus"), ("september", "september"), ("october", "oktober"),
    ("november", "november"), ("december", "december"),
    ("spring", "voorjaar"), ("summer", "zomer"), ("autumn", "najaar"),
    ("winter", "winter"), ("coins", "stuks"), ("and", "en"),
    # losse rangtelwoorden, voor gevallen als 'Second/third quarter'
    ("first", "eerste"), ("second", "tweede"), ("third", "derde"),
    ("fourth", "vierde"), ("last", "laatste"),
]


def translate_date(raw: str) -> str:
    """'Fourth quarter of 2024' -> 'vierde kwartaal van 2024'."""
    if not raw:
        return raw
    out = " ".join(raw.split()).strip(": –-")   # de ECB laat soms een dubbele punt staan
    for src, dst in DATE_WORDS:
        out = re.sub(r"(?<![a-z])" + re.escape(src) + r"(?![a-z])", dst, out, flags=re.I)
    # Geen beginhoofdletter: in het Nederlands worden maanden en seizoenen klein
    # geschreven, ook aan het begin van zo'n losse veldwaarde.
    return out


def load_translations():
    """Nederlandse vertalingen uit data/nl/*.json, samengevoegd op munt-id."""
    out = {}
    nl_dir = ROOT / "data" / "nl"
    if not nl_dir.exists():
        return out
    for path in sorted(nl_dir.glob("*.json")):
        with open(path, encoding="utf-8") as fh:
            out.update(json.load(fh))
    return out


def check_ids_stable(coins):
    """Elk munt-id dat ooit is uitgegeven moet blijven bestaan.

    Aan die id's hangen de vinkjes, notities en foto's op de telefoon. Past de ECB een
    titel aan, dan verandert het afgeleide id mee en zou de munt stilletjes uit de
    verzameling vallen. Daarom stopt het bouwen hier, tot het oude id in
    data/aliases.json naar het nieuwe verwijst.
    """
    path = ROOT / "data" / "coins.json"
    if not path.exists():
        return
    now = {c["id"] for c in coins}
    aliases = load("aliases.json")
    gone = [c["id"] for c in load("coins.json")["coins"]
            if c["id"] not in now and aliases.get(c["id"]) not in now]
    if gone:
        raise SystemExit("deze munt-id's zouden verdwijnen; zet ze eerst in data/aliases.json: %s" % gone)


def main():
    regular = load("regular.json")
    comm = load("commemorative.json")
    coins = regular + comm

    # De reguliere munten zijn al Nederlands; de ECB-teksten van de herdenkingsmunten
    # krijgen hun vertaling uit data/nl/. Het Engels blijft als origineel bewaard.
    nl = load_translations()
    translated = 0
    for c in comm:
        entry = nl.get(fingerprint(c))
        if not entry:
            continue
        c["titleEn"] = c["title"]
        c["descriptionEn"] = c["description"]
        c["title"] = entry.get("title") or c["title"]
        c["description"] = entry.get("description") or c["description"]
        translated += 1

    known = {cc for cc, _, _ in ISSUERS}
    unknown = sorted({c["issuer"] for c in coins} - known)
    if unknown:
        raise SystemExit("munten van onbekende uitgevers: %s" % unknown)

    ids = [c["id"] for c in coins]
    if len(ids) != len(set(ids)):
        raise SystemExit("dubbele munt-ids in de samengevoegde catalogus")
    check_ids_stable(coins)

    for c in coins:
        c["issueDateEn"] = c["issueDate"]
        c["issueDate"] = translate_date(c["issueDate"])
        c["mintageText"] = translate_date(c["mintageText"])
        c["image"] = c["id"]                       # img/thumb/<id>.webp en img/full/<id>.webp
        if c.get("jointIssue"):
            c["jointName"] = JOINT_NAMES.get(c["jointIssue"], c["jointIssue"])

    # Sorteren: land (Nederlandse naam), dan reguliere munten voor herdenkingsmunten,
    # dan op jaar. Zo staat de catalogus meteen in de volgorde van het album.
    order = {cc: i for i, (cc, _, _) in enumerate(ISSUERS)}
    coins.sort(key=lambda c: (order[c["issuer"]], 0 if c["type"] == "regular" else 1,
                              c.get("year") or 0, c["title"]))

    years = sorted({c["year"] for c in coins if c["type"] == "commemorative"})
    catalog = {
        "version": date.today().isoformat(),
        "source": "Europese Centrale Bank (ecb.europa.eu)",
        "counts": {
            "total": len(coins),
            "regular": len(regular),
            "commemorative": len(comm),
            "issuers": len(ISSUERS),
            "translated": translated,
        },
        "years": years,
        "issuers": [
            {
                "code": cc,
                "name": name,
                "since": since,
                "regular": sum(1 for c in coins if c["issuer"] == cc and c["type"] == "regular"),
                "commemorative": sum(1 for c in coins if c["issuer"] == cc and c["type"] == "commemorative"),
            }
            for cc, name, since in ISSUERS
        ],
        "coins": coins,
    }

    write_json(ROOT / "data" / "coins.json", catalog)
    print("%d munten (%d regulier, %d herdenking) over %d uitgevers, jaren %d-%d"
          % (len(coins), len(regular), len(comm), len(ISSUERS), years[0], years[-1]),
          file=sys.stderr)
    print("vertaald naar het Nederlands: %d van %d herdenkingsmunten"
          % (translated, len(comm)), file=sys.stderr)


if __name__ == "__main__":
    main()
