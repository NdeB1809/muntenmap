# Muntenmap

Een verzamelmap voor 2-euromunten die als app op je telefoon werkt. Alle munten van
alle 25 uitgevers, met foto en beschrijving, en per munt een vinkje of je hem hebt.

Geen account, geen abonnement, geen server: alles staat op je eigen apparaat.

## Wat erin zit

- **622 munten**: 38 reguliere nationale zijden en 584 herdenkingsmunten (2004 t/m 2025)
- **25 uitgevers**: 21 eurolanden plus Andorra, Monaco, San Marino en Vaticaanstad
- Per munt: officiële ECB-foto, wat erop staat, oplage, uitgiftedatum en randschrift,
  hoe zeldzaam de oplage is ten opzichte van de rest, de gemeenschappelijke keerzijde
  met afbeelding, en de fysieke kenmerken
- Per munt van jou: een vinkje, een eigen foto en een notitie
- Munten toevoegen met één tik op het plusje, zonder de munt te openen
- Werkt offline, ook zonder bereik

## De vijf schermen

| Scherm | Waarvoor |
|---|---|
| **Album** | Bladeren per land, zien welke vakjes nog leeg zijn |
| **Mijn map** | Alles wat je al hebt, bij elkaar: per land, op jaartal of op volgorde van toevoegen |
| **Zoeken** | Het scherm voor onderweg: tik de vlag en het jaartal aan, en je weet meteen of je de munt al hebt. Bovenaan zit een scanner (proef) die de tekst van een foto leest |
| **Voortgang** | Kaart van Europa die inkleurt, totalen en de stand per jaar |
| **Meer** | Back-up, offline zetten, opslagstatus en bronvermelding |

## Op je telefoon zetten

Open de URL in Safari (iPhone) of Chrome (Android) en kies **Deel → Zet op beginscherm**.
Daarna start hij als een echte app: schermvullend, en offline bruikbaar.

Tik in het scherm **Meer** op *Alle muntfoto's offline zetten* als je zonder bereik wilt
kunnen bladeren. Dat is ongeveer 30 MB — doe het op wifi.

## Back-up: belangrijk

Je verzameling staat alleen in de opslag van je browser. Op een iPhone mag het systeem
die opruimen zodra de app zeven dagen niet geopend is, en het wissen van je
Safari-geschiedenis kan hem meenemen. Bewaar dus af en toe een back-up via
**Meer → Back-up opslaan of versturen**; op een telefoon opent dat het deelmenu zodat je
hem in één tik in OneDrive of Drive zet.

De app herinnert je er zelf aan, op twee manieren: bij **drie of meer** wijzigingen, en
ook bij minder wijzigingen als je laatste back-up **zeven dagen** oud is. Dat tweede is er
voor wie maar af en toe iets toevoegt: die haalt de teller anders nooit, terwijl juist die
gebruiker het meeste risico loopt. Zijn er geen wijzigingen, dan zwijgt de app — ook bij
een oude back-up.

Op een iPhone heeft de app op je beginscherm **eigen opslag**, los van Safari. Voer je
munten in via de browser en zet je hem daarna op je beginscherm, dan start die leeg op:
maak eerst een back-up en zet die in de app terug.

## Lokaal draaien

```bash
python -m http.server 8123
```

Open daarna `http://localhost:8123`. Op je telefoon in hetzelfde wifi-netwerk:
`http://<ip-van-je-laptop>:8123`.

De app moet via een webserver draaien; direct openen van `index.html` werkt niet,
omdat browsers ES-modules en service workers dan blokkeren.

## De catalogus bijwerken

Zodra de ECB een nieuwe jaarpagina publiceert:

```bash
python tools/scrape_comm.py --from 2004 --to 2027
python tools/scrape_regular.py
python tools/build_regular.py
python tools/build_catalog.py            # past data/nl/ toe
python tools/build_images.py --urls
powershell tools/download_images.ps1
python tools/build_images.py
python tools/check_completeness.py
```

Verhoog daarna `VERSION` in `sw.js`, zodat geïnstalleerde apps de nieuwe catalogus ophalen.

### De losse onderdelen

| Bestand | Doet |
|---|---|
| `tools/scrape_comm.py` | Leest de ECB-jaarpagina's met herdenkingsmunten |
| `tools/scrape_regular.py` | Leest de ECB-pagina met nationale zijden |
| `tools/build_regular.py` | Handgecureerde tabel van de 38 reguliere ontwerpen |
| `tools/build_catalog.py` | Voegt alles samen tot `data/coins.json` |
| `tools/build_images.py` | Zet de foto's om naar WebP in twee maten |
| `tools/download_images.ps1` | Downloadt de foto's (PowerShell, vanwege de Windows-certificaten) |
| `tools/build_flags.py` | Tekent de vereenvoudigde vlaggen |
| `tools/build_icons.py` | Maakt de app-iconen |
| `tools/check_completeness.py` | Vergelijkt de telling met Wikipedia |
| `tools/translations.py` | Houdt bij welke ECB-teksten nog vertaald moeten worden |

Handgeschreven gegevens staan op precies twee plekken: `tools/build_regular.py` (de 38
reguliere ontwerpen) en `data/nl/` (de Nederlandse vertalingen). Al het andere komt
rechtstreeks uit de bron en wordt bij elke run opnieuw opgebouwd.

### De Nederlandse vertalingen

De ECB publiceert alleen in het Engels. De vertalingen staan er los naast in `data/nl/*.json`,
met als sleutel een vingerafdruk van de brontekst. Dat heeft twee voordelen: de vijf
gezamenlijke uitgiftes delen dezelfde tekst over 13 tot 19 landen en hoeven maar één keer
vertaald te worden, en wijzigt de ECB een tekst, dan verandert de vingerafdruk mee en wordt
de verouderde vertaling niet meer toegepast.

```bash
python tools/translations.py status
```

toont hoeveel er vertaald is en wat er nog open staat; `next 50` zet de volgende vijftig
onvertaalde teksten klaar in `cache/next_batch.json`. Uitgiftedata en oplageteksten worden
regelgebaseerd vertaald in `build_catalog.py` — de ECB gebruikt daarvoor een klein, vast
vocabulaire. Het Engelse origineel blijft in de catalogus staan (`titleEn`, `descriptionEn`)
en is in de app opvraagbaar onderaan elk muntdetail.

### Twee keuzes in de vormgeving

**Munten die je nog niet hebt blijven zichtbaar.** In een eerste versie waren ze zwaar
vergrijsd en doorzichtig, als lege vakjes in een album. Dat leest prettig als je bladert,
maar het maakt zoeken juist lastig: je wilt de munt kunnen herkennen die je in je hand
hebt. Nu zit het verschil in de ring rond de munt en het vinkje. In het album mag het nog
iets meer als een leeg vakje ogen (`.coin-grid.album`), bij zoeken en in je eigen map
staat alles op volle sterkte (`.coin-grid.bright`).

**Vaste muntgegevens staan in code, niet in de catalogus.** Diameter, gewicht, samenstelling
en de gemeenschappelijke keerzijde zijn voor alle 622 munten identiek; die 622 keer herhalen
zou `coins.json` onnodig laten opzwellen. Ze staan daarom in `js/spec.js`. Daar zit ook de
regel welke keerzijde bij welk jaar hoort: het nieuwe ontwerp geldt vanaf 2007, behalve voor
Italië, San Marino, Vaticaanstad, Oostenrijk en Portugal — die stapten pas in 2008 over.

### Munt-id's zijn permanent

De `id` van een munt (`nl-2022-35-years-of-the-erasmus-programme`) is de sleutel waar je
vinkjes, notities en foto's aan hangen. Verander die na publicatie nooit meer. Moet er
toch iets hernoemd worden, zet dan `"oude-id": "nieuwe-id"` in `data/aliases.json`.

## Bron en verantwoording

Alle muntafbeeldingen, beschrijvingen, oplagecijfers en uitgiftedata komen van de
[Europese Centrale Bank](https://www.ecb.europa.eu/euro/coins/html/index.en.html).
De ECB staat vrij hergebruik van deze informatie toe, mits de ECB accuraat als bron
wordt vermeld — wat in de app zelf gebeurt, in het scherm **Meer** en bij elke munt.

Deze app is niet van de ECB en houdt bewust geen muntwaardes bij.

De vlaggen zijn zelf getekend en bewust vereenvoudigd: op 24 pixels wordt een
gedetailleerd wapen toch een vlekje.

## Bekende beperkingen

- **2026 ontbreekt.** De ECB had ten tijde van de laatste scrape nog geen jaarpagina voor
  2026 online. `check_completeness.py` bevestigt dat er verder niets mist: elk verschil met
  Wikipedia is hoogstens twee munten, precies wat een land in één jaar mag uitgeven.
- **Vier Vaticaanse munten hebben geen foto**, omdat de ECB daar zelf nog een
  'coming soon'-plaatje toont. Ze staan wel in de catalogus, met de melding
  *afbeelding volgt*.
- **Reguliere munten zijn per ontwerp**, niet per jaartal. Nederland-Willem-Alexander is
  één vakje, of je er nu een uit 2015 of 2022 hebt.
- **Muntherkenning naar ontwerp zit er niet in.** Apps als CoinSnap gebruiken daarvoor een
  getraind AI-model; de beeldzoekdienst van Numista kost €100 activatie plus €100 per maand.
  Wat er wél in zit is een scanner die de *tekst* van een foto leest (zie hieronder).
- **De scanner is een proef.** Hij leest met Tesseract het jaartal en de landnaam van een foto
  en vult daarmee de filters in; hij kijkt niet naar het ontwerp. Op de officiële ECB-plaatjes
  (540×540, letters van zo'n 12 pixels hoog) raadt hij 2 van de 9 munten goed en gokt hij
  nooit verkeerd. Op een echte telefoonfoto zijn de letters ruim tien keer groter, wat bij
  tekstherkenning zwaar meeweegt, dus in de praktijk gaat het waarschijnlijk beter — maar dat
  is niet gemeten. Griekse en Bulgaarse opschriften kan hij niet lezen: daarvoor zou een
  extra taalmodule nodig zijn.

  Technisch: op een 2-euromunt staat de landnaam langs de rand van de *binnenschijf*, en die
  tekst loopt in een cirkel terwijl OCR alleen horizontale regels leest. `js/ocr.js` rolt die
  band daarom eerst uit naar een rechte strook (poolcoördinaten) en leest daarnaast het
  middenveld, waar het jaartal meestal recht staat. De vergelijking met de opschriftentabel
  staat een paar tekenverschillen toe, omdat OCR op munten voorspelbaar struikelt: het splitst
  woorden ("SLOWEN SKO") en verwart V met W en E met B.

  De tekstlezer (~8 MB) wordt pas gedownload bij het eerste gebruik en daarna bewaard in een
  cache die een app-update overleeft. Valt de proef bij jou slecht uit, dan zijn `js/ocr.js`,
  `vendor/tesseract/` en het scanblok in `js/views/zoek.js` samen genoeg om hem te verwijderen.
