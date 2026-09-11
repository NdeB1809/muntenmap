// Eigenschappen die voor élke 2-euromunt gelden, plus de gemeenschappelijke keerzijde.
//
// Deze gegevens staan niet per munt in de catalogus omdat ze voor alle 622 munten
// identiek zijn; dat zou het databestand onnodig laten opzwellen.
// Bron: Europese Centrale Bank, ecb.europa.eu/euro/coins/common.

export const PHYSICAL = [
  ['Waarde', '2 euro'],
  ['Diameter', '25,75 mm'],
  ['Dikte', '2,20 mm'],
  ['Gewicht', '8,50 g'],
  ['Vorm', 'Rond'],
  ['Kleur', 'Buitenring zilverkleurig, kern goudkleurig'],
  ['Samenstelling', 'Buitenring koper-nikkel; kern drie lagen: nikkel-messing, nikkel, nikkel-messing'],
  ['Rand', 'Randschrift, fijn gekarteld'],
];

// De gemeenschappelijke zijde bestaat in twee ontwerpen, beide van de Belgische
// ontwerper Luc Luycx.
const OUD = {
  id: 'common-oud',
  naam: 'Eerste ontwerp',
  tekst: 'De Europese Unie zoals die was vóór de uitbreiding van 1 mei 2004: de vijftien '
       + 'toenmalige lidstaten staan als losse landen afgebeeld. Rechts staan de twaalf '
       + 'sterren van de Europese vlag, met daartussen de waarde en het woord EURO.',
};
const NIEUW = {
  id: 'common-nieuw',
  naam: 'Tweede ontwerp',
  tekst: 'Een aardrijkskundige afbeelding van heel Europa, dus zonder landsgrenzen. Dit ontwerp '
       + 'kwam er toen de Unie te veel leden kreeg om ze allemaal apart te tonen. Rechts staan '
       + 'opnieuw de twaalf sterren, de waarde en het woord EURO.',
};

// Italië, San Marino, Vaticaanstad, Oostenrijk en Portugal stapten een jaar later over
// dan de rest: zij gebruiken het nieuwe ontwerp pas vanaf 2008.
const LATE = new Set(['IT', 'SM', 'VA', 'AT', 'PT']);

/**
 * Welke gemeenschappelijke zijde hoort bij deze munt?
 * @returns {{id:string,naam:string,tekst:string}[]} een of, bij reguliere munten die
 *   de overgang meemaakten, allebei.
 */
export function commonSides(coin) {
  const omslag = LATE.has(coin.issuer) ? 2008 : 2007;
  const van = coin.type === 'regular' ? coin.yearFrom : coin.year;
  const tot = coin.type === 'regular' ? (coin.yearTo || new Date().getFullYear()) : coin.year;

  // Het jaartal in het label volgt het omslagjaar van dit land, zodat een Italiaanse
  // munt uit 2007 niet ten onrechte 'tot en met 2006' krijgt.
  const oud = { ...OUD, naam: `${OUD.naam} (tot en met ${omslag - 1})` };
  const nieuw = { ...NIEUW, naam: `${NIEUW.naam} (vanaf ${omslag})` };

  if (tot < omslag) return [oud];
  if (van >= omslag) return [nieuw];
  return [oud, nieuw];                 // de munt liep door de overgang heen
}

/** Plaatst de oplage in verhouding tot de rest van de catalogus. */
export function mintageContext(coin, alle) {
  if (!coin.mintage) return null;
  const oplages = alle
    .filter((c) => c.mintage && c.type === 'commemorative')
    .map((c) => c.mintage)
    .sort((a, b) => a - b);
  if (oplages.length < 20) return null;

  const lager = oplages.filter((n) => n < coin.mintage).length;
  const pct = Math.round((lager / oplages.length) * 100);
  const mediaan = oplages[Math.floor(oplages.length / 2)];

  let oordeel;
  if (pct <= 10) oordeel = 'zeldzaam';
  else if (pct <= 33) oordeel = 'vrij zeldzaam';
  else if (pct <= 66) oordeel = 'doorsnee';
  else if (pct <= 90) oordeel = 'ruim geslagen';
  else oordeel = 'zeer ruim geslagen';

  return {
    oordeel,
    pct,
    zin: `${oordeel} — van ${pct}% van alle herdenkingsmunten zijn er minder geslagen `
       + `(doorsnee is ${mediaan.toLocaleString('nl-NL')} stuks).`,
  };
}

/**
 * Wat er op de nationale zijde staat om het land aan te duiden, zoals je het op de
 * munt leest. Bedoeld voor het schermpje 'welk land is dit?': je ziet SLOVENSKO of
 * ΕΛΛΗΝΙΚΗ ΔΗΜΟΚΡΑΤΙΑ staan en weet niet welk land dat is.
 *
 * Gecontroleerd tegen de ECB-beschrijvingen in de catalogus; waar die alleen een
 * afkorting noemen staat dat erbij, want 'RF' of 'RI' raad je niet zomaar.
 */
export const COUNTRY_MARKS = [
  { code: 'AD', script: 'latijn', marks: ['ANDORRA'] },
  { code: 'AT', script: 'latijn', marks: ['REPUBLIK ÖSTERREICH'] },
  { code: 'BE', script: 'latijn', marks: ['BELGIE · BELGIQUE · BELGIEN'], kort: 'BE' },
  { code: 'BG', script: 'cyrillisch', marks: ['БЪЛГАРИЯ'] },
  { code: 'CY', script: 'grieks', marks: ['ΚΥΠΡΟΣ'], extra: 'KIBRIS' },
  { code: 'DE', script: 'latijn', marks: ['BUNDESREPUBLIK DEUTSCHLAND'], kort: 'D' },
  { code: 'EE', script: 'latijn', marks: ['EESTI'] },
  { code: 'ES', script: 'latijn', marks: ['ESPAÑA'] },
  { code: 'FI', script: 'latijn', marks: ['SUOMI FINLAND'], kort: 'FI' },
  { code: 'FR', script: 'latijn', marks: ['RÉPUBLIQUE FRANÇAISE'], kort: 'RF' },
  { code: 'GR', script: 'grieks', marks: ['ΕΛΛΗΝΙΚΗ ΔΗΜΟΚΡΑΤΙΑ'] },
  { code: 'HR', script: 'latijn', marks: ['HRVATSKA'], kort: 'HR' },
  { code: 'IE', script: 'latijn', marks: ['ÉIRE'] },
  { code: 'IT', script: 'latijn', marks: ['REPVBBLICA ITALIANA'], kort: 'RI' },
  { code: 'LT', script: 'latijn', marks: ['LIETUVA'] },
  { code: 'LU', script: 'latijn', marks: ['LËTZEBUERG', 'LUXEMBOURG'] },
  { code: 'LV', script: 'latijn', marks: ['LATVIJA'], kort: 'LV' },
  { code: 'MC', script: 'latijn', marks: ['MONACO'] },
  { code: 'MT', script: 'latijn', marks: ['MALTA'] },
  { code: 'NL', script: 'latijn', marks: ['KONING(IN) DER NEDERLANDEN'] },
  { code: 'PT', script: 'latijn', marks: ['PORTUGAL'] },
  { code: 'SI', script: 'latijn', marks: ['SLOVENIJA'] },
  { code: 'SK', script: 'latijn', marks: ['SLOVENSKO'] },
  { code: 'SM', script: 'latijn', marks: ['SAN MARINO'] },
  { code: 'VA', script: 'latijn', marks: ['CITTÀ DEL VATICANO'] },
];

export const SCRIPTS = [
  ['grieks', 'Griekse letters', 'Zie je Griekse letters, dan is het een van deze twee.'],
  ['cyrillisch', 'Cyrillische letters', 'Cyrillisch schrift komt maar op één 2-euromunt voor.'],
  ['latijn', 'Gewone letters', 'Op alfabet, zoals het op de munt staat.'],
];
