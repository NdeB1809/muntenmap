# Muntenmap — projectcontext

Dit bestand is de overdracht van het gesprek waarin deze app is gebouwd. Claude Code leest
het automatisch bij een nieuwe sessie in deze map, dus een nieuwe chat hoeft niet opnieuw te
beginnen. Alles wat hier staat is bij het schrijven geverifieerd tegen de code.

Voor gebruikersdocumentatie: zie `README.md`. Dit bestand gaat over *waarom* de app is zoals
hij is, en welke wegen al doodliepen.

---

## Wat het is

Een verzamelmap voor 2-euromunten, als PWA op de telefoon van de gebruiker.

| | |
|---|---|
| Live | https://ndeb1809.github.io/muntenmap/ |
| Repo | https://github.com/NdeB1809/muntenmap (publiek) |
| Munten | 622 — 38 reguliere nationale zijden, 584 herdenkingsmunten (2004 t/m 2025) |
| Uitgevers | 25 |
| Omvang | 32,6 MB |
| Service worker | `v9` |
| Catalogusversie | 2026-08-25 |

De gebruiker is Niels: verzamelt zelf, is geen ontwikkelaar, werkt op Windows 11, en heeft
zijn hele verzameling inmiddels met de hand ingevoerd. Hij voegt er één à twee keer per
maand iets aan toe. Nederlandstalig; de app en alle teksten zijn Nederlands.

## Uitgangspunten die hij expliciet koos

- **Geen abonnement.** Hij kwam van CoinSnap en wilde daar juist vanaf.
- **Geen server, geen account.** Alles staat op zijn toestel; niets gaat naar een dienst.
- **Geen muntwaardes.** Bewust weggelaten: te veel onderhoud.
- **Reguliere munten per ontwerp**, niet per jaartal. Nederland-Willem-Alexander is één
  vakje, of je er nu een uit 2015 of 2022 hebt.
- **2026 blijft ontbreken** tot de ECB die jaarpagina publiceert. Aanvullen vanuit Wikipedia
  is voorgesteld en afgewezen.

---

## Hoe je dit project draait

```bash
python -m http.server 8123        # of via .claude/launch.json, naam "muntenmap"
```

**Pushen kan vanuit deze sessie**, de inloggegevens zitten in Git Credential Manager:

```powershell
Set-Location "C:\Claude\Overig\Verzamelmap"; git push origin main
```

Daarna duurt het één tot drie minuten voor GitHub Pages de site opnieuw heeft gebouwd.
Controleer met een verse fetch van `sw.js` of de nieuwe `VERSION` erop staat.

### Valkuilen op deze machine

- **Python kan geen HTTPS.** Geen CA-bundel geïnstalleerd; elke `urllib`-aanroep faalt op
  certificaatverificatie. Downloaden gaat via PowerShell `Invoke-WebRequest`, dat de
  certificaatopslag van Windows gebruikt. Python doet alleen het parsen.
- **Backslashes sneuvelen in de Bash-tool.** Een patch-script met `\\d` in een Python-string
  komt als `\d` aan. Schrijf regex-zware bestanden met de Write-tool, of bouw escapes op met
  `chr(92)`.
- **`git` staat niet in het PATH van de gebruiker zijn eigen PowerShell** (wel in het
  systeem-PATH, maar zijn shell erft een oudere omgeving). Hij heeft `$env:Path += ";C:\Program Files\Git\cmd"` nodig,
  of Git Bash. In deze sessie werkt `git` gewoon.
- **De Run-knop onder een codeblok draait niet-interactief.** Git Credential Manager mag daar
  geen inlogvenster openen, dus een eerste push mislukt er stil. Dat moet in zijn eigen
  terminalvenster.

### Testen: de service worker zit in de weg

Bij lokaal testen serveert de service worker oude bestanden. Vaste volgorde, anders zoek je
je scheel naar een wijziging die er wel degelijk in zit:

```js
for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
for (const k of await caches.keys()) await caches.delete(k);
// pas hierna, want anders onderschept de service worker het nog:
await fetch('js/gewijzigd.js', { cache: 'reload' });
location.reload();
```

Screenshots werken niet in deze omgeving. Testen gaat via `javascript_tool`: DOM uitlezen,
knoppen aanklikken, en resultaten terugsturen als object.

---

## Opbouw

```
index.html          app shell, vijf tabbladen
css/app.css         donker album-thema, goudaccenten
js/
  app.js            hash-router, back-upmelding
  catalog.js        laadt data/coins.json, filter- en zoekfuncties
  db.js             IndexedDB: owned, photos, meta
  spec.js           vaste muntgegevens + opschriften per land
  photo.js          camera-invoer, verkleinen
  ui.js             el(), coinTile met snelknop, coinGrid, toast
  views/            album, mijn, zoek, detail, stats, instellingen
data/
  coins.json        de catalogus die de app leest (gegenereerd)
  commemorative.json / regular.json    tussenproducten
  nl/*.json         Nederlandse vertalingen, op vingerafdruk
  aliases.json      oud munt-id -> nieuw, voor migraties
img/thumb|full      WebP, 240 px en 720 px
img/flag            zelfgetekende, vereenvoudigde SVG-vlaggen
tools/              scrapers en bouwscripts (Python)
```

### Ontwerpbeslissingen met een reden

**Munt-id's zijn permanent.** `nl-2022-35-years-of-the-erasmus-programme` is de sleutel waar
zijn vinkjes, notities en foto's aan hangen. Nooit hernoemen; gebruik `data/aliases.json`.
De id's komen uit de Engelse ECB-titel, ook al is de weergave Nederlands — dat is bewust,
want de brontitel is het stabiele anker.

**Vaste gegevens in code, niet in de catalogus.** Diameter, gewicht, samenstelling en de
gemeenschappelijke keerzijde zijn voor alle 622 munten gelijk. Die staan in `js/spec.js`,
niet 622 keer herhaald in `coins.json`.

**Vertalingen op vingerafdruk, niet op munt-id.** `data/nl/*.json` heeft als sleutel een
SHA1 van de Engelse brontekst. Twee voordelen: de vijf gezamenlijke uitgiftes delen dezelfde
tekst over 13 tot 19 landen en hoefden maar één keer vertaald, en wijzigt de ECB een tekst,
dan verandert de vingerafdruk mee en wordt de verouderde vertaling niet meer toegepast.
`python tools/translations.py status` toont de stand.

**Twee caches.** `muntenmap-shell-vN` gaat mee in de versiewissel; `muntenmap-bulk` bevat de
muntfoto's en blijft staan, zodat een app-update geen 30 MB opnieuw laat downloaden.

**Installatie met `cache: 'reload'`.** `cache.addAll()` mag uit de HTTP-cache van de browser
putten; daardoor belandde er bij een versieophoging alsnog een oud bestand in de nieuwe
cache. Dat is een echte bug geweest.

**Opruimen op voorvoegsel.** De activate-stap wist alles wat met `muntenmap-` begint en niet
in de huidige set zit. Eerder bleef `muntenmap-images` — een oude naam — voorgoed staan, met
tientallen MB op het toestel tot gevolg.

---

## Gegevensbron

Alles komt van de Europese Centrale Bank, die vrij hergebruik toestaat mits de bron vermeld
wordt. Dat gebeurt in de app (scherm **Meer** en bij elke munt) en in de README.

De scrapers bouwen `data/coins.json` en `img/` volledig opnieuw op. Handgeschreven gegevens
staan op precies twee plekken: `tools/build_regular.py` (de 38 reguliere ontwerpen, met
Nederlandse titels en jaarbereiken) en `data/nl/` (de vertalingen).

Bijwerken zodra de ECB een nieuwe jaarpagina publiceert:

```bash
python tools/scrape_comm.py --from 2004 --to 2027
python tools/scrape_regular.py
python tools/build_regular.py
python tools/build_catalog.py
python tools/build_images.py --urls
powershell tools/download_images.ps1
python tools/build_images.py
python tools/check_completeness.py
python tools/verify.py
```

Verhoog daarna `VERSION` in `sw.js`.

**Controles die echt iets zeggen.** `check_completeness.py` legt de telling per land naast
Wikipedia. Bij de laatste run was elk verschil precies +1 of +2 — het maximum dat een land
per jaar mag uitgeven — en die 26 ontbrekende munten zijn allemaal 2026. Een verschil groter
dan 2 is wél verdacht en geeft exitcode 1. `verify.py` controleert of alle afbeeldingen,
vlaggen, iconen en js-modules bestaan waar de app en de service worker ze verwachten.

Bijzonderheden die je anders over het hoofd ziet:

- De ECB-afbeeldings-URL's zijn **niet** systematisch benoemd (`comm_2004_va.jpg` naast
  `Lithuania.jpg` naast `Andorra_01.jpg`). Parsen, niet construeren. En het `/html` in het
  pad moet blijven staan.
- Gezamenlijke uitgiftes staan in één box met N afbeeldingen; de landnaam zit in de
  bestandsnaam. Uitzonderingen staan in `JOINT_IMAGE_FIX` in `scrape_comm.py`, waaronder een
  bestand dat de ECB zelf fout benoemd heeft (Duitsland 2022).
- Vier Vaticaanse munten hebben geen foto: de ECB toont daar zelf nog een placeholder.
  Die tonen in de app "afbeelding volgt".

---

## Wat geprobeerd en verworpen is

Dit is het waardevolste deel van deze overdracht. Stel deze dingen niet opnieuw voor zonder
nieuw argument.

### De scanner (OCR met Tesseract) — eruit gehaald

Er heeft een scanner in gezeten die de tekst van een muntfoto probeerde te lezen. Na een
gebruiksperiode: **geen enkele keer gewerkt**. Twee oorzaken.

Een fout: de muntrand werd uitgerold tot een strook van ruim tienduizend pixels breed. Safari
op iOS geeft boven de maximale canvasbreedte geen foutmelding maar een **leeg beeld**, dus
twee van de drie leesronden lazen niets. Op Windows ligt die grens veel hoger, dus bij het
testen viel het niet op.

En fundamenteler: Tesseract is getraind op gedrukte tekst op papier. Een munt is gegraveerd
metaal — geen kleurverschil tussen letter en ondergrond, alleen schaduw, en kromme tekst.
Zelfs met de fout hersteld bleef het op de officiële ECB-plaatjes bij **2 van de 9**.

Onderweg geprobeerd en verworpen: Otsu-drempelwaarde (maakte het aantoonbaar slechter bij
ongelijke belichting op metaal), en de buitenring uitrollen (daar staan alleen de twaalf
sterren; de landnaam staat langs de rand van de *binnenschijf*).

Wat wel bleek te werken en bewaard is gebleven: de vergelijking met de opschriftentabel
negeert spaties en staat tekenverschillen toe, omdat OCR op munten voorspelbaar struikelt —
het las `SLOWEN SKO` en `20 15`.

### Beeldherkenning via Numista

De beeldzoekdienst kost **€100 activatie, €100 per maand minimum en €0,03 per foto**, en
beeldzoeken zit expliciet niet in de gratis laag. Precies het abonnementsmodel waar hij
vanaf wilde.

### Echte AI-herkenning — open, niet gedaan

Een model dat naar het *ontwerp* kijkt in plaats van naar letters zou wel werken. Kosten zijn
verwaarloosbaar: ongeveer een halve cent per foto met Haiku 4.5 ($1/MTok in, $5/MTok uit),
bij zijn gebruik een paar cent per jaar.

Maar: de Messages API kan **niet** rechtstreeks vanuit een browser worden aangeroepen — geen
CORS, geen `anthropic-dangerous-direct-browser-access`. Er is dus een klein tussenstukje op
een server voor nodig (Cloudflare Workers gratis laag volstaat) plus een API-account met
creditcard. Dat breekt met "geen server, geen abonnement", en de foto verlaat dan het
toestel.

Voorgelegd met die afwegingen; hij koos voor de eenvoudiger oplossing. Het staat open als
hij het ooit toch wil.

### Wat ervoor in de plaats kwam

**"Welk land is dit?"** in het zoekscherm: per land het opschrift zoals het op de munt staat,
gegroepeerd op schrift, met Grieks en cyrillisch bovenaan omdat je die niet kunt intypen.
Tikken vult het land in en wist andere filters — een jaartal uit een vorige zoekopdracht zou
anders stilletjes bijna alles wegfilteren, en die knopjes staan op een telefoon onder de
vouw. De opschriften staan in `COUNTRY_MARKS` in `js/spec.js`, nagelopen tegen de
ECB-beschrijvingen.

Bijvangst: zoeken op het opschrift werkte al, omdat de beschrijvingen die letterlijk
vermelden. `LIETUVA` geeft 18 treffers, allemaal Litouwen.

---

## Feedback die tot wijzigingen leidde

Alle drie waren echte fouten, geen smaakkwesties. Hou daar rekening mee: zijn feedback is
raak en concreet.

1. **Niet-bezeten munten waren zwaar vergrijsd.** Dat leest prettig als "leeg vakje" bij
   bladeren, maar maakt zoeken juist lastig — je wilt de munt herkennen die je in je hand
   hebt. Nu zit het verschil in de ring en het vinkje. Album houdt een lichte grijstint
   (`.coin-grid.album`), zoeken en Mijn map staan op volle sterkte (`.coin-grid.bright`).
2. **Toevoegen kostte drie schermwissels per munt.** Elke munt in een raster heeft nu een
   plusje dat direct aan- of afvinkt, met tellers die meebewegen.
3. **De scanner werkte niet.** Zie hierboven.

---

## Aandachtspunten voor de gebruiker

**Opslag op iOS is kwetsbaar.** Het systeem mag de opslag opruimen van een app die zeven
dagen niet geopend is, en Safari-geschiedenis wissen kan hem meenemen. Hij voegt maar één à
twee keer per maand iets toe, dus dat risico is reëel. Daarom waarschuwt de app bij **drie**
wijzigingen én bij minder wijzigingen zodra de laatste back-up **zeven dagen** oud is. Zonder
wijzigingen zwijgt hij, ook bij een oude back-up.

**Home-screen-app en Safari hebben op iOS gescheiden opslag.** Munten ingevoerd in de browser
staan niet in de app op het beginscherm. Bij twijfel: back-up maken in de ene, terugzetten in
de andere.

**Back-up gaat via het deelmenu** waar dat kan, zodat OneDrive één tik weg is. JSON staat op
iOS niet altijd op de lijst met deelbare bestandstypen; daarom wordt bij weigering hetzelfde
bestand als `.txt` met `text/plain` aangeboden. Terugzetten accepteert beide en parseert de
inhoud altijd als JSON.

**Bijwerken** = app helemaal afsluiten en opnieuw openen. Eén keer is genoeg; dat is gemeten.

---

## Open punten

- **2026 ontbreekt** tot de ECB die jaarpagina publiceert. Draai dan de scrape opnieuw en
  laat `check_completeness.py` bevestigen dat de verschillen met Wikipedia verdwijnen.
- **Vier Vaticaanse munten zonder foto**; lost zichzelf op als de ECB ze vrijgeeft.
- **Echte AI-herkenning** staat open, zie hierboven.
- **Munten zonder leesbaar opschrift** zijn nog een gat: "Welk land is dit?" werkt op tekst.
  Als hij daar vaker op vastloopt, is herkenning aan wapens of symbolen de volgende stap.
- **Nog niet getest op een echt toestel**: de eigen foto bij een munt, en of het deelmenu
  bij de back-up daadwerkelijk verschijnt.

---

## Toon

Hij waardeert dat er hardop gezegd wordt wat níet werkt en waarom, met getallen erbij. Het
terugnemen van de scanner ging goed omdat de meting (2 van de 9) er gewoon bij stond. Schrijf
Nederlands, zonder jargon waar het niet hoeft, en zeg het als iets een gok is.
