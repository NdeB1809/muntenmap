# -*- coding: utf-8 -*-
"""Bouwt data/regular.json: de reguliere nationale zijden van de 2-euromunt.

De ECB beschrijft alle ontwerpseries van een land in een lopende tekst, die niet
betrouwbaar automatisch per ontwerp te splitsen is. Daarom staat hier een
handgecureerde tabel (38 ontwerpen); de afbeeldingen en de bron-URL komen uit
cache/regular_raw.json, zodat een nieuwe scrape de plaatjes vanzelf bijwerkt.

Kolommen: landcode, index in de afbeeldingenlijst van de ECB, id-slug, titel,
vanaf-jaar, tot-en-met-jaar (None = nog in omloop), beschrijving, randschrift.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from ecb_common import CACHE, ROOT, write_json

E_2_6 = "2 **, zesmaal herhaald"
E_2_6_ALT = "2 **, zesmaal herhaald, afwisselend rechtop en omgekeerd"
E_2S_6_ALT = "2*, zesmaal herhaald, afwisselend rechtop en omgekeerd"
E_ES = "2 *, zesmaal herhaald, afwisselend rechtop en omgekeerd"

DESIGNS = [
 ("AD", 0, "wapenschild", "Wapenschild van Andorra", 2014, None,
  "Het wapenschild van Andorra met de wapenspreuk “virtus unita fortior” (verenigde deugd is sterker). "
  "Andorra sloot op 30 juni 2011 een monetaire overeenkomst met de EU en mag sindsdien eigen euromunten uitgeven.",
  E_2_6),
 ("AT", 0, "bertha-von-suttner", "Bertha von Suttner", 2002, None,
  "Portret van pacifiste en Nobelprijswinnares Bertha von Suttner, symbool voor de Oostenrijkse inzet voor vrede. "
  "Oostenrijk koos een serie met bloemen, architectuur en beroemde personen; ontwerp van Josef Kaiser.",
  "2 EURO ***, viermaal herhaald, afwisselend rechtop en omgekeerd"),
 ("BE", 0, "albert-ii-serie-1", "Koning Albert II (eerste serie)", 1999, 2007,
  "Koning Albert II in het binnenste deel van de munt. Het koninklijk monogram — een hoofdletter “A” onder een kroon — "
  "staat samen met het jaartal tussen de twaalf sterren in de buitenring. Ontwerp van Jan Alfons Keustermans.",
  E_2_6_ALT),
 ("BE", 1, "albert-ii-serie-2", "Koning Albert II (tweede serie)", 2008, 2013,
  "In 2008 licht aangepast aan de richtsnoeren van de Europese Commissie: opnieuw koning Albert II, maar nu staan het "
  "monogram, het jaartal, de muntmeestertekens en de landcode “BE” in het binnenste deel van de munt.",
  E_2_6_ALT),
 ("BE", 2, "filip-serie-3", "Koning Filip (derde serie)", 2014, None,
  "Sinds 2014: koning Filip met zijn monogram “FP” en de landcode “BE”. De muntmeestertekens staan aan weerszijden "
  "van het jaartal.",
  E_2_6_ALT),
 ("BG", 0, "paisios-van-hilendar", "Paisios van Hilendar", 2026, None,
  "Portret van de heilige Paisios van Hilendar, sleutelfiguur van de Bulgaarse nationale wedergeboorte en auteur van "
  "de Slavo-Bulgaarse Geschiedenis. Met het jaartal, het opschrift “БЪЛГАРИЯ” en het woord “ЕВРО” in cyrillisch "
  "schrift. Bulgarije voerde de euro in op 1 januari 2026.",
  "БОЖЕ ПАЗИ БЪЛГАРИЯ (God bescherme Bulgarije), tweemaal — normaal en omgekeerd"),
 ("HR", 0, "kaart-van-kroatie", "Kaart van Kroatië", 2023, None,
  "Een kaart van Kroatië op de kenmerkende Kroatische schaakbordachtergrond, met het jaartal en het opschrift "
  "“HRVATSKA”. Ontwerp van Ivan Šivak.",
  "O LIJEPA O DRAGA O SLATKA SLOBODO (O mooie, o dierbare, o zoete vrijheid), uit Gundulić’ toneelstuk Dubravka"),
 ("CY", 0, "kruisvormig-idool", "Kruisvormig idool", 2008, None,
  "Een kruisvormig idool uit het chalcolithicum (ongeveer 3000 v.Chr.). Dit kenmerkende voorbeeld van prehistorische "
  "kunst van het eiland verwijst naar de plaats van Cyprus in de vroege beschaving.",
  "2 ΕΥΡΩ 2 EURO, tweemaal herhaald"),
 ("EE", 0, "kaart-van-estland", "Kaart van Estland", 2011, None,
  "Alle Estse euromunten dragen hetzelfde ontwerp: de omtrek van Estland met het woord “Eesti” (Estland).",
  "EESTI ○, tweemaal herhaald"),
 ("FI", 0, "kruipbraam", "Kruipbraam", 1999, None,
  "Kruipbramen en kruipbraambloesem, naar een ontwerp van Raimo Heino. Finland koos drie ontwerpen die aansluiten bij "
  "motieven van eerdere nationale munten.",
  "SUOMI FINLAND ***, waarbij de ster een leeuwenkop is"),
 ("FR", 0, "levensboom-serie-1", "Levensboom (eerste serie)", 1999, 2021,
  "Een boom die leven, continuïteit en groei symboliseert, binnen een zeshoek en omringd door de Franse wapenspreuk "
  "“Liberté, Égalité, Fraternité”. Ontwerp van Joaquin Jimenez.",
  E_2_6_ALT),
 ("FR", 1, "levensboom-serie-2", "Levensboom (tweede serie)", 2022, None,
  "Sinds 2022: eiken- en olijftakken die samen de levensboom vormen en staan voor kracht, standvastigheid en vrede. "
  "De boom en de wapenspreuk staan binnen een zeshoek.",
  E_2_6_ALT),
 ("DE", 0, "bondsadelaar", "Bondsadelaar", 2002, None,
  "De adelaar, het traditionele symbool van Duitse soevereiniteit, omringd door de twaalf sterren van Europa. "
  "Ontwerp van Heinz en Sneschana Russewa-Hoyer. De munt draagt een muntteken A, D, F, G of J, afhankelijk van de "
  "munt waar hij geslagen is.",
  "EINIGKEIT UND RECHT UND FREIHEIT (eenheid, recht en vrijheid), met de bondsadelaar"),
 ("GR", 0, "roof-van-europa", "De roof van Europa", 2002, None,
  "Een tafereel uit een mozaïek in Sparta (derde eeuw n.Chr.): Europa wordt geschaakt door Zeus in de gedaante van een "
  "stier. Europa is de mythologische figuur waarnaar Europa is vernoemd. Ontwerp van beeldhouwer Georges Stamatopoulos.",
  "ΕΛΛΗΝΙΚΗ ΔΗΜΟΚΡΑΤΙΑ * (Helleense Republiek)"),
 ("IE", 0, "keltische-harp", "Keltische harp", 2002, None,
  "De Keltische harp, traditioneel symbool van Ierland, met het jaartal en het opschrift “Éire” (Ierland). "
  "De harp is getekend door Jarlath Hayes. Alle Ierse euromunten dragen hetzelfde ontwerp.",
  E_2_6_ALT),
 ("IT", 0, "dante-alighieri", "Dante Alighieri", 2002, None,
  "Een portret van Dante Alighieri, naar een tekening van Rafaël die zich in de Julius II-vleugel van het Vaticaans "
  "paleis bevindt. Italië koos voor elke waarde een ander meesterwerk.",
  E_2S_6_ALT),
 ("LV", 0, "letse-volksmaagd", "Letse volksmaagd", 2014, None,
  "Een Letse volksmaagd, oorspronkelijk gebruikt op de zilveren 5-lats-munt uit 1929. Ontwerp van Guntars Sietiņš.",
  "DIEVS * SVĒTĪ * LATVIJU (God zegene Letland)"),
 ("LT", 0, "vytis", "Vytis, het wapen van Litouwen", 2015, None,
  "Het wapen van de Republiek Litouwen, de Vytis, met het land van uitgifte “LIETUVA” en het jaartal. "
  "Ontwerp van beeldhouwer Antanas Žukauskas.",
  "LAISVĖ * VIENYBĖ * GEROVĖ * (vrijheid * eenheid * welvaart)"),
 ("LU", 0, "groothertog-henri", "Groothertog Henri", 2002, None,
  "Het profiel van Zijne Koninklijke Hoogheid groothertog Henri, met het jaartal en het woord “Lëtzebuerg”. "
  "Ontwerp van Yvette Gastauer-Claire, in overleg met het hof en de Luxemburgse regering.",
  E_2_6_ALT),
 ("MT", 0, "maltezer-kruis", "Maltezer kruis", 2008, None,
  "Het embleem van de Soevereine Orde van Malta. Tijdens het bewind van de Orde over Malta (1530–1798) raakte het "
  "achtpuntige kruis met het eiland verbonden; het staat nu bekend als het Maltezer kruis.",
  "2**, zesmaal herhaald, afwisselend rechtop en omgekeerd"),
 ("MC", 0, "rainier-iii", "Vorst Rainier III", 2001, 2005,
  "De eerste serie, uitgegeven vanaf 2002, toont vorst Rainier III.",
  E_2_6_ALT),
 ("MC", 1, "albert-ii", "Vorst Albert II", 2006, 2024,
  "De tweede serie, ingevoerd in 2006, toont een portret van vorst Albert II.",
  E_2_6_ALT),
 ("MC", 2, "albert-ii-frontaal", "Vorst Albert II (frontaal portret)", 2025, None,
  "De derde serie, ingevoerd in 2025, toont een frontaal portret van vorst Albert II.",
  E_2_6_ALT),
 ("NL", 0, "beatrix", "Koningin Beatrix", 1999, 2013,
  "Koningin Beatrix met het opschrift “Beatrix Koningin der Nederlanden”. Ontwerp van Bruno Ninaber van Eyben.",
  "GOD * ZIJ * MET * ONS *"),
 ("NL", 1, "willem-alexander", "Koning Willem-Alexander", 2014, None,
  "Sinds 2014: koning Willem-Alexander met het opschrift “Willem-Alexander Koning der Nederlanden”. "
  "De muntmeestertekens staan aan weerszijden van het jaartal.",
  "GOD * ZIJ * MET * ONS *"),
 ("PT", 0, "koninklijk-zegel-1144", "Koninklijk zegel van 1144", 2002, None,
  "De kastelen en wapenschilden van Portugal tussen de Europese sterren, met als middelpunt het koninklijk zegel van "
  "1144. Het staat voor dialoog, uitwisseling van waarden en de dynamiek van de opbouw van Europa. "
  "Ontwerp van Vítor Manuel Fernandes dos Santos.",
  "vijf wapenschilden en zeven kastelen, gelijkmatig verdeeld"),
 ("SM", 0, "palazzo-pubblico", "Palazzo Pubblico", 2002, 2016,
  "Het regeringsgebouw van San Marino, het Palazzo Pubblico.",
  E_2S_6_ALT),
 ("SM", 1, "heilige-marinus", "De heilige Marinus", 2017, None,
  "Een portret van de heilige Marinus, detail van een schilderij van Giovan Battista Urbinelli.",
  E_2S_6_ALT),
 ("SK", 0, "dubbelkruis", "Dubbelkruis op drie heuvels", 2009, None,
  "Het dubbelkruis op drie heuvels uit het nationale wapen van Slowakije.",
  "SLOVENSKÁ REPUBLIKA, met twee sterren en een lindeblad"),
 ("SI", 0, "france-preseren", "France Prešeren", 2007, None,
  "De dichter France Prešeren met het opschrift “Shivé naj vsi naródi” (Gods zegen over alle volkeren), een regel uit "
  "zijn gedicht Zdravljica die ook in het Sloveense volkslied staat.",
  "SLOVENIJA, gevolgd door een gegraveerde punt"),
 ("ES", 0, "juan-carlos-i-serie-1", "Koning Juan Carlos I (eerste serie)", 1999, 2009,
  "Een portret van koning Juan Carlos I de Borbón y Borbón.",
  E_ES),
 ("ES", 1, "juan-carlos-i-serie-2", "Koning Juan Carlos I (tweede serie)", 2010, 2014,
  "In 2010 licht herzien om te voldoen aan de gemeenschappelijke richtsnoeren van de Europese Commissie: het jaartal "
  "staat nu in het binnenste deel van de munt.",
  E_ES),
 ("ES", 2, "felipe-vi", "Koning Felipe VI", 2015, None,
  "Sinds 2015: koning Felipe VI met de landsaanduiding “ESPAÑA 2015”. Het muntteken staat rechts van de beeltenis.",
  E_ES),
 ("VA", 0, "johannes-paulus-ii", "Paus Johannes Paulus II", 2002, 2005,
  "De eerste serie, uitgegeven tussen 2002 en 2005, toont paus Johannes Paulus II.",
  E_2S_6_ALT),
 ("VA", 1, "sede-vacante-2005", "Sede Vacante 2005", 2005, 2006,
  "Uitgegeven tussen juni 2005 en maart 2006: het wapen van de kardinaal-camerlengo, waarnemend staatshoofd van "
  "Vaticaanstad, over het embleem van de Apostolische Kamer. Daaromheen “SEDE VACANTE” en het jaartal in Romeinse "
  "cijfers, “MMV”. Ontwerp van D. Longo.",
  E_2S_6_ALT),
 ("VA", 2, "benedictus-xvi", "Paus Benedictus XVI", 2006, 2013,
  "De derde serie, uitgegeven tussen april 2006 en december 2013, toont paus Benedictus XVI. Links staan de initialen "
  "van de ontwerper (“DL”).",
  E_2S_6_ALT),
 ("VA", 3, "franciscus-portret", "Paus Franciscus (portret)", 2014, 2016,
  "De vierde serie, voor het eerst uitgegeven in januari 2014, toont paus Franciscus.",
  E_2S_6_ALT),
 ("VA", 4, "franciscus-wapen", "Wapen van paus Franciscus", 2017, None,
  "De vijfde serie, voor het eerst uitgegeven in maart 2017, toont het wapen van de soeverein van Vaticaanstad.",
  E_2S_6_ALT),
]


def main():
    with open(CACHE / "regular_raw.json", encoding="utf-8") as fh:
        raw = {x["issuer"]: x for x in json.load(fh)}
    coins, seen = [], set()

    for cc, idx, sl, title, y_from, y_to, desc, edge in DESIGNS:
        if cc not in raw:
            raise SystemExit("land %s staat niet op de ECB-pagina met nationale zijden" % cc)
        images = raw[cc]["images"]
        if idx >= len(images):
            raise SystemExit("%s: afbeelding %d bestaat niet (ECB toont er %d)" % (cc, idx, len(images)))
        cid = "%s-reg-%s" % (cc.lower(), sl)
        if cid in seen:
            raise SystemExit("dubbel id: %s" % cid)
        seen.add(cid)
        coins.append({
            "id": cid,
            "issuer": cc,
            "type": "regular",
            "year": y_from,
            "yearFrom": y_from,
            "yearTo": y_to,
            "title": title,
            "description": desc,
            "edge": edge,
            "mintage": None,
            "mintageText": "",
            "issueDate": "",
            "jointIssue": None,
            "imageUrl": images[idx],
            "sourceUrl": raw[cc]["sourceUrl"],
        })

    # Controle: elke afbeelding die de ECB toont moet precies een keer gecureerd zijn.
    for cc, x in raw.items():
        used = sum(1 for c in coins if c["issuer"] == cc)
        if used != len(x["images"]):
            raise SystemExit("%s: %d ontwerpen gecureerd, ECB toont %d afbeeldingen"
                             % (cc, used, len(x["images"])))

    write_json(ROOT / "data" / "regular.json", coins)
    print("%d reguliere ontwerpen over %d landen"
          % (len(coins), len(set(c["issuer"] for c in coins))), file=sys.stderr)


if __name__ == "__main__":
    main()
