# -*- coding: utf-8 -*-
"""Genereert vereenvoudigde SVG-vlaggen in img/flag/.

Bewust vereenvoudigd: in de app worden ze op 20-28 px getoond, waar een
gedetailleerd wapen toch een vlekje wordt. Banen en verhoudingen kloppen;
wapens en emblemen zijn teruggebracht tot een enkele vorm in de juiste kleur.
Zelf getekend, dus geen externe bron nodig en volledig offline bruikbaar.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import ROOT

W, H = 30, 20

# (kind, banen als (kleur, gewicht), embleem of None)
# embleem = (x, y, straal, vulkleur, randkleur of None)
FLAGS = {
    "ad": ("v", [("#10069F", 1), ("#FEDD00", 1), ("#D0103A", 1)], (15, 10, 3.2, "#C7B37F", "#8A6D3B")),
    "at": ("h", [("#ED2939", 1), ("#FFFFFF", 1), ("#ED2939", 1)], None),
    "be": ("v", [("#2D2926", 1), ("#FAE042", 1), ("#ED2939", 1)], None),
    "bg": ("h", [("#FFFFFF", 1), ("#00966E", 1), ("#D62612", 1)], None),
    "hr": ("h", [("#FF0000", 1), ("#FFFFFF", 1), ("#171796", 1)], (15, 10, 3.2, "#FFFFFF", "#C8102E")),
    "cy": ("cy", [], None),
    "ee": ("h", [("#0072CE", 1), ("#2D2926", 1), ("#FFFFFF", 1)], None),
    "fi": ("cross", [("#FFFFFF", 0), ("#002F6C", 0)], None),
    "fr": ("v", [("#002395", 1), ("#FFFFFF", 1), ("#ED2939", 1)], None),
    "de": ("h", [("#2D2926", 1), ("#DD0000", 1), ("#FFCE00", 1)], None),
    "gr": ("gr", [], None),
    "ie": ("v", [("#169B62", 1), ("#FFFFFF", 1), ("#FF883E", 1)], None),
    "it": ("v", [("#008C45", 1), ("#F4F5F0", 1), ("#CD212A", 1)], None),
    "lv": ("h", [("#9E3039", 2), ("#FFFFFF", 1), ("#9E3039", 2)], None),
    "lt": ("h", [("#FDB913", 1), ("#006A44", 1), ("#C1272D", 1)], None),
    "lu": ("h", [("#ED2939", 1), ("#FFFFFF", 1), ("#00A1DE", 1)], None),
    "mt": ("mt", [], None),
    "mc": ("h", [("#CE1126", 1), ("#FFFFFF", 1)], None),
    "nl": ("h", [("#AE1C28", 1), ("#FFFFFF", 1), ("#21468B", 1)], None),
    "at_": ("h", [], None),
    "pt": ("v", [("#006600", 2), ("#FF0000", 3)], (12, 10, 3.2, "#FFFFFF", "#FFE800")),
    "sm": ("h", [("#FFFFFF", 1), ("#5EB6E4", 1)], (15, 10, 3.0, "#FFFFFF", "#C8B273")),
    "sk": ("h", [("#FFFFFF", 1), ("#0B4EA2", 1), ("#EE1C25", 1)], (11, 10, 3.4, "#EE1C25", "#FFFFFF")),
    "si": ("h", [("#FFFFFF", 1), ("#005CE6", 1), ("#ED1C24", 1)], (9, 7.5, 3.0, "#FFFFFF", "#005CE6")),
    "es": ("h", [("#AA151B", 1), ("#F1BF00", 2), ("#AA151B", 1)], (10, 10, 2.8, "#AD1519", "#F1BF00")),
    "va": ("v", [("#FFE000", 1), ("#FFFFFF", 1)], (22, 10, 3.0, "#FFFFFF", "#C8B273")),
}
FLAGS.pop("at_")

FRAME = '<rect x=".25" y=".25" width="29.5" height="19.5" fill="none" stroke="rgba(0,0,0,.25)" stroke-width=".5"/>'


def bands(kind, spec):
    total = sum(w for _, w in spec) or 1
    out, pos = [], 0.0
    span = W if kind == "v" else H
    for color, weight in spec:
        size = span * weight / total
        if kind == "v":
            out.append('<rect x="%.3f" y="0" width="%.3f" height="20" fill="%s"/>' % (pos, size, color))
        else:
            out.append('<rect x="0" y="%.3f" width="30" height="%.3f" fill="%s"/>' % (pos, size, color))
        pos += size
    return out


def build(cc, kind, spec, emblem):
    parts = []
    if kind in ("h", "v"):
        parts += bands(kind, spec)
    elif kind == "cross":                       # Finland: nordisch kruis
        parts.append('<rect width="30" height="20" fill="#FFFFFF"/>')
        parts.append('<rect x="0" y="8" width="30" height="4" fill="#002F6C"/>')
        parts.append('<rect x="9" y="0" width="4" height="20" fill="#002F6C"/>')
    elif kind == "gr":                          # Griekenland: 9 banen + kanton met kruis
        parts.append('<rect width="30" height="20" fill="#FFFFFF"/>')
        for i in range(0, 9, 2):
            parts.append('<rect x="0" y="%.3f" width="30" height="2.222" fill="#0D5EAF"/>' % (i * 20 / 9))
        parts.append('<rect x="0" y="0" width="11.111" height="11.111" fill="#0D5EAF"/>')
        parts.append('<rect x="0" y="4.44" width="11.111" height="2.222" fill="#FFFFFF"/>')
        parts.append('<rect x="4.44" y="0" width="2.222" height="11.111" fill="#FFFFFF"/>')
    elif kind == "cy":                          # Cyprus: eiland in koperkleur, olijftakken
        parts.append('<rect width="30" height="20" fill="#FFFFFF"/>')
        parts.append('<ellipse cx="15" cy="8.5" rx="6" ry="2.6" fill="#D57800"/>')
        parts.append('<path d="M11 13 q4 3 8 0" fill="none" stroke="#435125" stroke-width="1"/>')
    elif kind == "mt":                          # Malta: wit/rood met het George Cross
        parts.append('<rect width="30" height="20" fill="#FFFFFF"/>')
        parts.append('<rect x="15" y="0" width="15" height="20" fill="#CF142B"/>')
        parts.append('<rect x="2.5" y="2.5" width="5" height="5" fill="#CCCCCC" stroke="#9AA0A6" stroke-width=".4"/>')

    if emblem:
        x, y, r, fill, stroke = emblem
        s = ' stroke="%s" stroke-width=".7"' % stroke if stroke else ""
        parts.append('<circle cx="%s" cy="%s" r="%s" fill="%s"%s/>' % (x, y, r, fill, s))

    parts.append(FRAME)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20" role="img">'
            + "".join(parts) + "</svg>")


def main():
    out = ROOT / "img" / "flag"
    out.mkdir(parents=True, exist_ok=True)
    for cc, (kind, spec, emblem) in sorted(FLAGS.items()):
        (out / (cc + ".svg")).write_text(build(cc, kind, spec, emblem), encoding="utf-8")
    total = sum(p.stat().st_size for p in out.glob("*.svg"))
    print("%d vlaggen geschreven (%.1f kB totaal)" % (len(FLAGS), total / 1024))


if __name__ == "__main__":
    main()
