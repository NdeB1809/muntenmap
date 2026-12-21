# Muntenmap — projectcontext

Dit bestand is de overdracht van het gesprek waarin deze app is gebouwd. Claude Code leest
het automatisch bij een nieuwe sessie in deze map, dus een nieuwe chat hoeft niet opnieuw te
beginnen. Aantallen, versies, URL's en bestandspaden
zijn nagelopen; wat uit het geheugen of uit zoekresultaten komt staat onder
"Minder zeker dan het klinkt". Laatst bijgewerkt: 21 december 2026.

Voor gebruikersdocumentatie: zie `README.md`. Dit bestand gaat over *waarom* de app is zoals
hij is, en welke wegen al doodliepen.

---

## Wat het is

Een verzamelmap voor 2-euromunten, als PWA op de telefoon van de gebruiker.

| | |
|---|---|
| Live | https://ndeb1809.github.io/muntenmap/ |
| Repo | https://github.com/NdeB1809/muntenmap (publiek) |
| Munten | 644 — 38 reguliere nationale zijden, 606 herdenkingsmunten (2004 t/m 2026) |
| Uitgevers | 25 |
| Omvang | 33,8 MB |
| Service worker | `v11` |
| Catalogusversie | 2026-12-21 |

De gebruiker is Niels: verzamelt zelf, is geen ontwikkelaar, werkt op Windows 11, en heeft
zijn hele verzameling inmiddels met de hand ingevoerd. Hij voegt er één à twee keer per
maand iets aan toe. Nederlandstalig; de app en alle teksten zijn Nederlands.

## Uitgangspunten die hij expliciet koos

- **Geen abonnement.** Hij kwam van CoinSnap en wilde daar juist vanaf.
- **Geen server, geen account.** Alles staat op zijn toestel; niets gaat naar een dienst.
- **Geen muntwaardes.** Bewust weggelaten: te veel onderhoud.
- **Reguliere munten per ontwerp**, niet per jaartal. Nederland-Willem-Alexander is één
  vakje, of je er nu een uit 2015 of 2022 hebt.
- **Een jaar pas toevoegen als de ECB die jaarpagina publiceert**, niet vanuit Wikipedia.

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

Schermafdrukken werken inmiddels wel (`computer` met `screenshot`, na `resize_window` op
`mobile`). Bekijk elke wijziging aan de vormgeving zo: de eerste keer dat dat gebeurde kwamen
er meteen twee fouten uit die in de code niet opvielen. Overgangen tussen schermen lijken in
het paneel halverwege stil te staan; dat komt door het paneel. Zet voor een geautomatiseerde
test `document.startViewTransition = undefined`.

Bestanden in `cache/` staan niet in git maar worden door de testserver wel aangeboden. Handig
voor testscripts: `(await import('/cache/test.js')).default`.

---

## Opbouw

```
index.html          app shell, vijf tabbladen
css/app.css         donker album-thema, goudaccenten
js/
  app.js            hash-router, scrollpositie, back-upmelding, updatemelding
  catalog.js        laadt data/coins.json, filter- en zoekfuncties
  db.js             IndexedDB: owned, photos, meta
  spec.js           vaste muntgegevens + opschriften per land
  photo.js          camera-invoer, verkleinen
  ui.js             el(), coinTile met snelknop, coinGrid, toast met "ongedaan maken"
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
want de brontitel is het stabiele anker. `build_catalog.py` stopt als een bestaand id zou
verdwijnen.

**Vaste gegevens in code, niet in de catalogus.** Diameter, gewicht, samenstelling en de
gemeenschappelijke keerzijde zijn voor alle munten gelijk. Die staan in `js/spec.js`,
niet honderden keren herhaald in `coins.json`.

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
python tools/scrape_comm.py --from 2004 --to 2027 --refresh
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
Wikipedia. Bij de laatste run was elk verschil hoogstens 2 — het maximum dat een land per
jaar mag uitgeven — samen 11 munten, vermoedelijk allemaal uit 2026. Een verschil groter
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

**Correctie (21 december 2026):** hier stond dat de API niet rechtstreeks vanuit een browser
kan worden aangeroepen. Dat klopt niet. De voorafcontrole van de browser (CORS-preflight) op
`api.anthropic.com/v1/messages` slaagt met de header
`anthropic-dangerous-direct-browser-access`. Een echte aanroep is niet getest. Een server is
dus waarschijnlijk niet nodig. Wat wel blijft gelden: er is een API-account met betaling
nodig, de foto verlaat het toestel, en de sleutel staat dan leesbaar op dat toestel. Zet hem
dus nooit in de publieke repo, maar laat hem in de app invoeren.

De keuze hieronder is gemaakt op basis van die onjuiste informatie en mag dus opnieuw worden
voorgelegd. Controleer dan ook de modelnaam en prijzen; die zijn verouderd.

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

- **2026 kan nog groeien.** Binnengehaald op 21 december 2026 met 22 munten. Wikipedia telt er
  11 meer (BE, FI, GR, HR, IE, LT, PT, SM). Haal de pagina later opnieuw op met `--refresh`.
- **Vier Vaticaanse munten zonder foto**; lost zichzelf op als de ECB ze vrijgeeft.
- **Echte AI-herkenning** staat open, zie hierboven.
- **Munten zonder leesbaar opschrift** zijn nog een gat: "Welk land is dit?" werkt op tekst.
  Als hij daar vaker op vastloopt, is herkenning aan wapens of symbolen de volgende stap.
- **Nog niet getest op een echt toestel**: v10 als geheel, de eigen foto bij een munt, vegen
  tussen munten, en of het deelmenu bij de back-up daadwerkelijk verschijnt.
- Vertaling `152a018d2d5d` (Rijnland-Palts) noemt bewust František Chocholatý, terwijl de ECB
  "Chocola Frantisek" schrijft. Dat lijkt een verschrijving van de ECB; de naam komt uit het
  geheugen, niet uit een nagelopen bron.

## Versie 10 (21 december 2026)

Aanleiding: "kijk er nog eens met alle kennis van nu naar". Eerst is v9 veiliggesteld.

**Terug naar v9.** Het git-label `v9-backup-2026-12-21` en de map
`C:\Claude\Overig\Verzamelmap-backup-2026-12-21` (volledige kopie plus `muntenmap.bundle`).
Zet je v9 terug op de site, geef `VERSION` in `sw.js` dan een **nieuw, hoger** nummer, anders
halen telefoons hem niet op. `VERSION` en `SCHEMA` in `js/db.js` zijn expres gelijk gebleven:
v9 kan de opslag en de back-ups van v10 lezen (getest). Houd dat zo.

Wat er mis bleek in v9, en wat de les is:

- **`hidden` werkte niet** op elementen met `display: flex` of `grid`. De back-upbalk stond er
  daardoor altijd, ook leeg, en de terugpijl op elk scherm. Nu staat er een algemene
  `[hidden]`-regel bovenaan de CSS.
- **Terugzetten wiste eerst en las daarna.** Een schrijffout halverwege liet in een test 1 van
  de 32 munten over. Nu zit alles in één transactie. Schrijf nooit in losse stappen.
- **Een misklik op het vinkje wiste notitie en foto.** Nu met "Ongedaan maken".
- **Een notitie kon een verwijderde munt terugzetten**, en het veld verlaten telde altijd als
  wijziging. `setNote` doet nu niets als de munt weg is of de tekst gelijk.
- **Bij snel wisselen van scherm** werd de tweede tik genegeerd en bleef het verkeerde staan.
- **Terug uit een munt** bracht je bovenaan de lijst; nu op de plek waar je was.
- **Zoeken op "vlag" gaf 289 munten**, omdat elke beschrijving de Europese vlag noemt.
  Treffers in titel, land en jaar staan nu bovenaan, de rest onder een eigen kop.
- **Zes munten uit 2024 misten oplage of datum** door een regelafbreking in het ECB-label.
- `append()` zet `undefined` als tekst neer; `el()` slaat het over. Gebruik voor
  voorwaardelijke onderdelen `el()` of een lege string.

Nieuw: aantal exemplaren (`count` in de regel van een munt) met een filter "Dubbel", munt
omdraaien, bladeren met pijlen of vegen, "Zelfde ontwerp, ander land" bij gezamenlijke
uitgiften, en een melding als er een nieuwe app-versie klaarstaat.

### Minder zeker dan het klinkt

- Of de telefoon een iPhone of Android is, is nooit vastgesteld. Alles over iOS (opruimen na
  zeven dagen, gescheiden opslag, `.txt` delen, de canvasgrens bij de scanner) komt uit
  zoekresultaten of geheugen en is niet op een toestel getest.
- "Een keer afsluiten is genoeg" bij bijwerken is alleen in een desktopbrowser gemeten.
- In `COUNTRY_MARKS` zijn de volledige namen van AT, DE, FR, IT en NL uit het geheugen
  ingevuld. Ook sommige randschriften en beginjaren in `tools/build_regular.py`, en de naam
  Luc Luycx in `js/spec.js`, komen niet van de ECB.
- De vertalingen zijn door Claude gemaakt en door niemand nagelezen.
- De vormgeving is bekeken op schermafdrukken van een desktopbrowser op telefoonformaat, niet
  op een telefoon zelf.

### Repo

- De repo is publiek en dit bestand staat ook leesbaar op de website. Zet er niets
  persoonlijks in.
- Het git-adres in deze repo (`niels@users.noreply.github.com`) is door Claude ingesteld en
  hoort mogelijk bij een andere GitHub-gebruiker. Het account is `NdeB1809`.

---

## Toon

Hij waardeert dat er hardop gezegd wordt wat níet werkt en waarom, met getallen erbij. Het
terugnemen van de scanner ging goed omdat de meting (2 van de 9) er gewoon bij stond. Schrijf
Nederlands, zonder jargon waar het niet hoeft, en zeg het als iets een gok is.
