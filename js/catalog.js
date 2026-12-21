// Laadt data/coins.json en biedt de zoek- en filterfuncties die de schermen gebruiken.

import { COUNTRY_MARKS } from './spec.js';

let data = null;

/** Oude munt-id's die naar een nieuw id verwijzen. */
let aliases = {};

// Kleine letters zonder accenten, zodat 'preseren' ook 'Prešeren' vindt.
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const haal = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
};

export async function load() {
  if (data) return data;
  const [catalog, alias] = await Promise.all([
    haal('data/coins.json'),
    haal('data/aliases.json').catch(() => ({})),
  ]);
  aliases = alias || {};

  catalog.byId = new Map(catalog.coins.map((c) => [c.id, c]));
  catalog.issuerByCode = new Map(catalog.issuers.map((i) => [i.code, i]));
  for (const c of catalog.coins) {
    c.issuerName = catalog.issuerByCode.get(c.issuer).name;
    c.yearLabel = c.type === 'regular'
      ? (c.yearTo ? `${c.yearFrom}–${c.yearTo}` : `${c.yearFrom}–nu`)
      : String(c.year);
  }
  data = catalog;
  return data;
}

export const catalog = () => data;
export const coins = () => data.coins;
export const issuers = () => data.issuers;
export const resolveId = (id) => (data.byId.has(id) ? id : aliases[id] || id);
export const byId = (id) => data.byId.get(resolveId(id));
export const issuer = (code) => data.issuerByCode.get(code);
export const coinsOf = (code) => data.coins.filter((c) => c.issuer === code);

/** Dezelfde gezamenlijke uitgifte in andere landen. */
export const siblings = (coin) => (coin.jointIssue
  ? data.coins.filter((c) => c.jointIssue === coin.jointIssue && c.id !== coin.id)
  : []);

export const inJaar = (c, y) => (c.type === 'regular'
  ? y >= c.yearFrom && y <= (c.yearTo || 9999)
  : c.year === y);

/** Zoekteksten per munt; pas opgebouwd bij de eerste zoekopdracht. */
let index = null;

function bouwIndex() {
  const opschrift = new Map(COUNTRY_MARKS.map((m) => [m.code, [...m.marks, m.extra].filter(Boolean).join(' ')]));
  index = new Map(data.coins.map((c) => [c.id, {
    // Waar een munt over gaat. Ook de Engelse titel, zodat 'suffrage' werkt, en het
    // landsopschrift zoals het op de munt staat.
    kop: norm([c.title, c.titleEn, c.issuerName, c.jointName, opschrift.get(c.issuer)].filter(Boolean).join(' ')),
    tekst: norm([c.description, c.descriptionEn].filter(Boolean).join(' ')),
  }]));
}

/**
 * Doorzoekt de catalogus.
 *
 * Bijna elke beschrijving noemt 'de twaalf sterren van de Europese vlag'. Zou alles op één
 * hoop gaan, dan leverde 'vlag' of 'ster' honderden munten op met de bedoelde ertussen.
 * Daarom komen treffers in titel, land of jaar apart terug van treffers die alleen in de
 * beschrijving staan.
 * @param {{countries?:Set<string>, years?:Set<number>, text?:string}} f
 * @returns {{treffers:object[], beschrijving:object[]}}
 */
export function search(f = {}) {
  const words = f.text ? norm(f.text).split(/\s+/).filter(Boolean) : [];
  if (words.length && !index) bouwIndex();
  const treffers = [];
  const beschrijving = [];

  for (const c of data.coins) {
    if (f.countries && f.countries.size && !f.countries.has(c.issuer)) continue;
    if (f.years && f.years.size && ![...f.years].some((y) => inJaar(c, y))) continue;

    let inKop = true;
    let past = true;
    if (words.length) {
      const z = index.get(c.id);
      for (const w of words) {
        if (z.kop.includes(w) || (/^\d{4}$/.test(w) && inJaar(c, Number(w)))) continue;
        inKop = false;
        if (!z.tekst.includes(w)) { past = false; break; }
      }
    }
    if (past) (inKop ? treffers : beschrijving).push(c);
  }
  return { treffers, beschrijving };
}

/** Voortgang per land: { code: {have, total} }. */
export function progressByCountry(owned) {
  const out = new Map();
  for (const i of data.issuers) out.set(i.code, { have: 0, total: 0 });
  for (const c of data.coins) {
    const p = out.get(c.issuer);
    p.total += 1;
    if (owned.has(c.id)) p.have += 1;
  }
  return out;
}

/** Voortgang per jaar voor de herdenkingsmunten, nieuwste jaar eerst. */
export function progressByYear(owned) {
  const out = new Map();
  for (const c of data.coins) {
    if (c.type !== 'commemorative') continue;
    if (!out.has(c.year)) out.set(c.year, { have: 0, total: 0 });
    const p = out.get(c.year);
    p.total += 1;
    if (owned.has(c.id)) p.have += 1;
  }
  return [...out.entries()].sort((a, b) => b[0] - a[0]);
}
