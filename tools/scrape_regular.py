"""Leest de ECB-pagina met nationale zijden en bouwt cache/regular_raw.json.

De reguliere munten worden daarna met de hand gecureerd in data/regular.json:
de ECB beschrijft alle ontwerpseries van een land in één lopende tekst, die niet
betrouwbaar automatisch per ontwerp te splitsen is. Het gaat om 38 ontwerpen.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import CACHE, ECB, ROOT, country_code, fetch, read, text_of, write_json

URL = ECB + "/euro/coins/2euro/html/index.en.html"
H3 = re.compile(r"<h3>(.*?)</h3>", re.S)
IMG = re.compile(r'<img src="([^"]+)"')


def main():
    html = read(fetch(URL, CACHE / "html" / "national_sides.html"))
    section = re.search(r"<h3>€2</h3>(.*?)(?=<div class=\"splitter|</main>)", html, re.S)
    if not section:
        raise SystemExit("€2-sectie niet gevonden op de pagina met nationale zijden")

    out = []
    for chunk in section.group(1).split('<div class="box">')[1:]:
        head = text_of(H3.search(chunk).group(1))
        cc = country_code(head)
        imgs = [ECB + u for u in IMG.findall(chunk) if u.strip()]
        body = chunk[chunk.find('<div class="content-box">'):]
        body = re.sub(r"<a href=[^>]*>.*?</a>", "", body, flags=re.S)   # 'lees meer'-link
        out.append({
            "issuer": cc,
            "nameEn": head,
            "images": imgs,
            "text": text_of(H3.sub("", body)),
            "sourceUrl": URL,
        })

    write_json(CACHE / "regular_raw.json", out)
    print("%d landen, %d ontwerpen" % (len(out), sum(len(x["images"]) for x in out)), file=sys.stderr)


if __name__ == "__main__":
    main()
