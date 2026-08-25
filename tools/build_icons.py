# -*- coding: utf-8 -*-
"""Maakt de app-iconen: een gouden munt met een 2 erin, op de donkere albumkleur."""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import ROOT

BG = (20, 19, 15)
RING_OUT = (217, 179, 80)
RING_IN = (141, 115, 38)
FACE = (46, 41, 26)

SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" rx="96" fill="#14130f"/>
<circle cx="256" cy="256" r="176" fill="#2e291a" stroke="#d9b350" stroke-width="20"/>
<circle cx="256" cy="256" r="126" fill="none" stroke="#8d7326" stroke-width="10"/>
<text x="256" y="258" text-anchor="middle" dominant-baseline="central"
 font-family="Georgia, 'Times New Roman', serif" font-size="150" font-weight="bold"
 fill="#d9b350">2</text>
</svg>
"""


def font(size):
    for name in ("georgiab.ttf", "seguisb.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def png(size, maskable=False):
    im = Image.new("RGB", (size, size), BG)
    d = ImageDraw.Draw(im)
    # Bij een maskable icoon knipt het systeem de randen weg; daarom de munt kleiner.
    r = size * (0.30 if maskable else 0.345)
    c = size / 2
    d.ellipse([c - r, c - r, c + r, c + r], fill=FACE, outline=RING_OUT, width=max(2, int(size * 0.039)))
    ri = r * 0.715
    d.ellipse([c - ri, c - ri, c + ri, c + ri], outline=RING_IN, width=max(1, int(size * 0.02)))
    f = font(int(r * 1.15))
    d.text((c, c + size * 0.005), "2", font=f, fill=RING_OUT, anchor="mm")
    return im


def main():
    out = ROOT / "img" / "icon"
    out.mkdir(parents=True, exist_ok=True)
    (out / "icon.svg").write_text(SVG, encoding="utf-8")
    png(192).save(out / "icon-192.png")
    png(512).save(out / "icon-512.png")
    png(512, maskable=True).save(out / "icon-maskable-512.png")
    png(180).save(out / "apple-touch-icon.png")
    print("iconen geschreven naar %s" % out.relative_to(ROOT))


if __name__ == "__main__":
    main()
