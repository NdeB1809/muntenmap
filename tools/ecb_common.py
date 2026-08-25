"""Gedeelde hulpmiddelen voor het ophalen en opschonen van ECB-pagina's.

Downloaden gaat via PowerShell (Invoke-WebRequest), omdat de Python-installatie op
deze machine geen CA-bundel heeft en daardoor op SSL-verificatie stukloopt.
PowerShell gebruikt de certificaatopslag van Windows en werkt wel.
"""
import html as _html
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "cache"
ECB = "https://www.ecb.europa.eu"


def fetch(url: str, dest: Path, force: bool = False) -> Path:
    """Download url naar dest (met schijfcache). Geeft het pad terug."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0 and not force:
        return dest
    cmd = [
        "powershell", "-NoProfile", "-NonInteractive", "-Command",
        "$ProgressPreference='SilentlyContinue';"
        f"Invoke-WebRequest -Uri '{url}' -OutFile '{dest}' -UseBasicParsing -ErrorAction Stop",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not dest.exists():
        raise RuntimeError(f"download mislukt: {url}\n{res.stderr.strip()}")
    return dest


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


_TAG = re.compile(r"<[^>]+>")
_WS = re.compile(r"[ \t\u00a0]+")


def text_of(fragment: str) -> str:
    """HTML-fragment -> platte tekst, alinea's gescheiden door een lege regel."""
    s = re.sub(r"(?i)</p\s*>", "\n\n", fragment)
    s = re.sub(r"(?i)<br\s*/?>", "\n", s)
    s = _TAG.sub("", s)
    s = _html.unescape(s)
    s = s.replace("\u00a0", " ")
    s = _WS.sub(" ", s)
    s = re.sub(r"\n\s*\n\s*", "\n\n", s)
    return s.strip()


_SLUG_MAP = str.maketrans("àáâãäåèéêëìíîïòóôõöùúûüýÿñçšžāēīūčģķļņŗšūž",
                          "aaaaaaeeeeiiiiooooouuuuyyncszaeiucgklnrsuz")


def slug(s: str, maxlen: int = 44) -> str:
    s = _html.unescape(s).lower()
    s = s.replace("€", "euro").replace("&", "en")
    s = s.translate(_SLUG_MAP)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    if len(s) > maxlen:
        s = s[:maxlen].rsplit("-", 1)[0]
    return s.strip("-") or "munt"


def parse_volume(raw: str):
    """'2 million coins' / '500 000 coins' -> int, of None."""
    if not raw:
        return None
    s = raw.lower().replace(",", " ").replace("\u2009", " ")
    m = re.search(r"([\d]+(?:[.,]\d+)?)\s*million", s)
    if m:
        return int(round(float(m.group(1).replace(",", ".")) * 1_000_000))
    digits = re.findall(r"\d[\d ]*", s)
    if digits:
        n = re.sub(r"\s", "", max(digits, key=lambda d: len(re.sub(r"\s", "", d))))
        if n.isdigit():
            return int(n)
    return None


# landnaam op de ECB-pagina -> ISO-landcode
COUNTRY_CODE = {
    "andorra": "AD", "austria": "AT", "belgium": "BE", "bulgaria": "BG",
    "croatia": "HR", "cyprus": "CY", "estonia": "EE", "finland": "FI",
    "france": "FR", "germany": "DE", "greece": "GR", "ireland": "IE",
    "italy": "IT", "latvia": "LV", "lithuania": "LT", "luxembourg": "LU",
    "malta": "MT", "monaco": "MC", "netherlands": "NL", "the netherlands": "NL",
    "portugal": "PT", "san marino": "SM", "slovakia": "SK", "slovenia": "SI",
    "spain": "ES", "vatican": "VA", "vatican city": "VA",
}


def country_code(name: str) -> str:
    key = re.sub(r"\s+", " ", _html.unescape(name)).strip().lower()
    if key not in COUNTRY_CODE:
        raise KeyError(f"onbekend land: {name!r}")
    return COUNTRY_CODE[key]


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"geschreven: {path.relative_to(ROOT)} ({path.stat().st_size // 1024} kB)", file=sys.stderr)
