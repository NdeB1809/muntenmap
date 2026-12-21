"""Leest de ECB-jaarpagina's met €2-herdenkingsmunten en bouwt data/commemorative.json.

Gebruik:  python tools/scrape_comm.py [--from 2004] [--to 2026] [--refresh]
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import (CACHE, ECB, ROOT, country_code, fetch, parse_volume,
                        read, slug, text_of, write_json)

YEAR_URL = ECB + "/euro/coins/comm/html/comm_{y}.en.html"

# Tussen de twee woorden van een label kan een regelafbreking staan; dat kostte ons eerder
# de oplage of datum van zes munten uit 2024.
LABELS = r"(Feature|Description|(?:Estimated\s+)?Issuing\s+volume|Issuing\s+date)"
# De ECB is slordig met deze labels: de dubbele punt staat soms binnen en soms
# buiten de <strong>, met &nbsp;'s op willekeurige plekken ertussen.
_NB = r"(?:\s|&nbsp;|&#160;)*"
MARKER = re.compile(r"<strong>" + _NB + LABELS + _NB + r":?" + _NB + r"</strong>" + _NB + r":?" + _NB, re.I)
# Sommige pagina's zetten een label helemaal niet in <strong>; dan staat het als
# platte tekst midden in de waarde van het vorige label.
PLAIN = re.compile(r"(?:^|\n)[ \t]*" + LABELS + r"[ \t]*:[ \t]*", re.I)
FOOTER = re.compile(r"</main>|<div id=.feedback.", re.I)
H3 = re.compile(r"<h3>(.*?)</h3>", re.S)
WEBP = re.compile(r'srcset="([^"]+\.webp)"')
JPG = re.compile(r'<img src="([^"]+\.(?:jpg|png))"')

# Afbeeldingsnamen bij gezamenlijke uitgiftes die niet naar een land te herleiden
# zijn. Het resultaat wordt geverifieerd tegen JOINT_EXPECTED.
JOINT_IMAGE_FIX = {
    "2022_comm_EU1-erasmus 540x540": "Germany",   # ECB heeft dit bestand fout benoemd
    "Nederland": "Netherlands",
    "San_Marino": "San Marino",
}
JOINT_SKIP = {"Luxembourg_Face"}  # tweede aanzicht van dezelfde munt

JOINT_EXPECTED = {2007: 13, 2009: 16, 2012: 18, 2015: 19, 2022: 19}
JOINT_SLUG = {
    2007: "verdrag-van-rome-2007", 2009: "emu-10-jaar-2009",
    2012: "10-jaar-eurogeld-2012", 2015: "30-jaar-eu-vlag-2015",
    2022: "35-jaar-erasmus-2022",
}


def label_key(raw: str) -> str:
    return " ".join(raw.lower().split()).replace("estimated issuing volume", "issuing volume")


def parse_fields(chunk: str) -> dict:
    """Haalt Feature/Description/Issuing volume/Issuing date uit een content-box."""
    start = chunk.find('<div class="content-box">')
    body = chunk[start:] if start >= 0 else chunk
    cut = FOOTER.search(body)          # de laatste munt grenst aan de paginavoet
    if cut:
        body = body[:cut.start()]

    out, hits = {}, list(MARKER.finditer(body))
    for i, m in enumerate(hits):
        end = hits[i + 1].start() if i + 1 < len(hits) else len(body)
        key = label_key(m.group(1))
        out[key] = text_of(body[m.end():end])

    # Labels die niet in <strong> stonden alsnog uit de platte tekst vissen.
    for key in list(out):
        value = out[key]
        parts = list(PLAIN.finditer(value))
        if not parts:
            continue
        out[key] = value[:parts[0].start()].strip()
        for i, m in enumerate(parts):
            end = parts[i + 1].start() if i + 1 < len(parts) else len(value)
            k = label_key(m.group(1))
            out.setdefault(k, value[m.end():end].strip())
    return {k: v for k, v in out.items() if v}


def usable(url: str) -> bool:
    # De ECB zet een 'coming soon'-plaatje neer bij munten waarvan het ontwerp nog
    # niet vrijgegeven is. Dat bestand bestaat niet eens als download.
    return bool(url.strip()) and "placeholder" not in url.lower()


def images_in(chunk: str) -> list:
    imgs = [u for u in WEBP.findall(chunk) if usable(u)]
    if not imgs:
        imgs = [u for u in JPG.findall(chunk) if usable(u) and "shared/img" not in u]
    seen, uniq = set(), []
    for u in imgs:
        if u not in seen:
            seen.add(u)
            uniq.append(u)
    return uniq


def joint_country(img_url: str, year: int):
    """Landnaam afleiden uit de bestandsnaam van een gezamenlijke-uitgifte-afbeelding."""
    stem = Path(img_url).stem
    name = re.sub(r"^joint_comm_" + str(year) + "_", "", stem)
    name = re.sub(r"\d+$", "", name).strip()
    if name in JOINT_SKIP:
        return None
    name = JOINT_IMAGE_FIX.get(stem, JOINT_IMAGE_FIX.get(name, name))
    return name.replace("_", " ")


def scrape_year(year: int, refresh: bool) -> list:
    url = YEAR_URL.format(y=year)
    try:
        path = fetch(url, CACHE / "html" / ("comm_%d.html" % year), force=refresh)
    except RuntimeError:
        print("  %d: geen ECB-pagina - overgeslagen" % year, file=sys.stderr)
        return []

    html = read(path)
    base = url.rsplit("/", 1)[0]      # .../comm/html — de afbeeldingen staan hier relatief onder
    coins, ids = [], {}

    for chunk in html.split('<div class="box"')[1:]:
        heads = H3.findall(chunk)
        if not heads:
            continue
        head = text_of(heads[0])
        imgs = images_in(chunk)
        fields = parse_fields(chunk)
        feature = fields.get("feature") or head
        is_joint = head.lower().startswith("euro area")

        targets = []
        if is_joint:
            for u in imgs:
                name = joint_country(u, year)
                if name:
                    targets.append((name, u))
        else:
            targets.append((head, imgs[0] if imgs else None))

        for name, img in targets:
            try:
                cc = country_code(name)
            except KeyError as exc:
                raise SystemExit("%d: %s (afbeelding %s)" % (year, exc, img))
            cid = "%s-%d-%s" % (cc.lower(), year, slug(feature))
            ids[cid] = ids.get(cid, 0) + 1
            if ids[cid] > 1:
                cid = "%s-%d" % (cid, ids[cid])
            coins.append({
                "id": cid,
                "issuer": cc,
                "type": "commemorative",
                "year": year,
                "title": feature,
                "description": fields.get("description", ""),
                "mintage": parse_volume(fields.get("issuing volume", "")),
                "mintageText": fields.get("issuing volume", ""),
                "issueDate": fields.get("issuing date", ""),
                "jointIssue": JOINT_SLUG.get(year) if is_joint else None,
                "imageUrl": (base + "/" + img) if img else None,
                "sourceUrl": url,
            })

    if year in JOINT_EXPECTED:
        got = sum(1 for c in coins if c["jointIssue"])
        if got != JOINT_EXPECTED[year]:
            raise SystemExit("%d: gezamenlijke uitgifte telt %d landen, verwacht %d"
                             % (year, got, JOINT_EXPECTED[year]))

    gaps = [c["id"] for c in coins if not c["imageUrl"] or not c["description"]]
    print("  %d: %3d munten%s" % (year, len(coins), ("  ONVOLLEDIG: " + ", ".join(gaps)) if gaps else ""),
          file=sys.stderr)
    return coins


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="start", type=int, default=2004)
    ap.add_argument("--to", dest="end", type=int, default=2026)
    ap.add_argument("--refresh", action="store_true", help="cache negeren en opnieuw downloaden")
    args = ap.parse_args()

    all_coins = []
    for year in range(args.start, args.end + 1):
        all_coins.extend(scrape_year(year, args.refresh))

    write_json(ROOT / "data" / "commemorative.json", all_coins)
    print("totaal %d herdenkingsmunten" % len(all_coins), file=sys.stderr)


if __name__ == "__main__":
    main()
