// Laadt data/coins.json en biedt de zoek- en filterfuncties die de schermen gebruiken.

let data = null;

/** Munten waarvan een van de velden een oud id had, blijven zo vindbaar. */
let aliases = {};

export async function load() {
  if (data) return data;
  const [catalog, alias] = await Promise.all([
    fetch('data/coins.json').then((r) => r.json()),
    fetch('data/aliases.json').then((r) => r.json()).catch(() => ({})),
  ]);
  aliases = alias || {};

  catalog.byId = new Map(catalog.coins.map((c) => [c.id, c]));
  catalog.issuerByCode = new Map(catalog.issuers.map((i) => [i.code, i]));
  for (const c of catalog.coins) {
    c.issuerName = catalog.issuerByCode.get(c.issuer).name;
    // Ook de Engelse ECB-tekst meenemen, zodat 'Erasmus', 'suffrage' of een Engelse
    // themanaam net zo goed vindbaar is als de Nederlandse vertaling.
    c.haystack = [c.title, c.issuerName, c.description, c.jointName,
      c.titleEn, c.descriptionEn].filter(Boolean).join(' ').toLowerCase();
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

// Accenten weghalen, zodat 'preseren' ook 'Prešeren' vindt.
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Filtert de catalogus.
 * @param {{countries?:Set<string>, years?:Set<number>, text?:string, regular?:boolean}} f
 */
export function filter(f = {}) {
  const text = f.text ? norm(f.text.trim()) : '';
  const words = text ? text.split(/\s+/) : [];
  return data.coins.filter((c) => {
    if (f.countries && f.countries.size && !f.countries.has(c.issuer)) return false;
    if (f.years && f.years.size) {
      const hit = c.type === 'regular'
        ? [...f.years].some((y) => y >= c.yearFrom && y <= (c.yearTo || 9999))
        : f.years.has(c.year);
      if (!hit) return false;
    }
    if (words.length) {
      const hay = norm(c.haystack) + ' ' + c.yearLabel;
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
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

/** Voortgang per jaar voor de herdenkingsmunten. */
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
