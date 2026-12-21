// Persoonlijke gegevens in IndexedDB: welke munten je hebt, je notities en je eigen foto's.
// localStorage is hiervoor ongeschikt: dat kan alleen tekst en is beperkt tot enkele MB's.
//
// VERSION en SCHEMA bewust niet verhogen zolang het niet echt moet: een oudere versie van
// de app weigert dan de opslag of de back-up, en dan is teruggaan niet meer mogelijk.
// Een extra veld in een regel (zoals 'count') is geen reden: oude versies laten dat staan.

const NAME = 'muntenmap';
const VERSION = 1;
const SCHEMA = 1;

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('owned')) db.createObjectStore('owned', { keyPath: 'coinId' });
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const db = req.result;
      // Een telefoon kan de verbinding verbreken als de app lang op de achtergrond staat.
      db.onclose = () => { dbPromise = null; };
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

const vraag = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

/**
 * Voert werk uit binnen één transactie: het lukt helemaal, of er verandert niets.
 * @param {string[]} stores
 * @param {'readonly'|'readwrite'} mode
 * @param {(store:(name:string)=>IDBObjectStore)=>Promise<any>} werk  mag alleen wachten
 *   op verzoeken aan deze transactie; op iets anders wachten sluit hem voortijdig.
 */
async function transactie(stores, mode, werk) {
  let t;
  try {
    t = (await open()).transaction(stores, mode);
  } catch {
    dbPromise = null;                    // verbinding bleek verbroken: eenmaal opnieuw
    t = (await open()).transaction(stores, mode);
  }
  const klaar = new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('De opslag heeft de wijziging geweigerd.'));
  });
  klaar.catch(() => {});                 // wordt hieronder afgehandeld
  let uit;
  try {
    uit = await werk((naam) => t.objectStore(naam));
  } catch (err) {
    try { t.abort(); } catch { /* was al afgebroken */ }
    throw err;
  }
  await klaar;
  return uit;
}

export const get = (store, key) => transactie([store], 'readonly', (s) => vraag(s(store).get(key)));
export const all = (store) => transactie([store], 'readonly', (s) => vraag(s(store).getAll()));

// ---- afgeleide hulpfuncties -------------------------------------------------

export async function meta(key, fallback = null) {
  const row = await get('meta', key);
  return row === undefined ? fallback : row.value;
}

/** Set met de ids van alle munten die je hebt. */
export async function ownedIds() {
  return new Set((await all('owned')).map((r) => r.coinId));
}

export async function ownedMap() {
  return new Map((await all('owned')).map((r) => [r.coinId, r]));
}

/** Hoeveel exemplaren heb je? Een regel zonder aantal telt als één. */
export const aantal = (row) => (row ? Math.max(1, row.count || 1) : 0);

/**
 * Houdt bij hoeveel wijzigingen er zijn sinds de laatste back-up, en sinds wanneer.
 * Dat tweede is nodig omdat iOS de opslag van een app mag opruimen die zeven dagen
 * niet geopend is: bij weinig wijzigingen telt verstreken tijd zwaarder dan aantal.
 * Hoort in dezelfde transactie als de wijziging zelf, zodat snel achter elkaar tikken
 * geen tellingen kwijtraakt.
 */
async function tel(s, by = 1) {
  const m = s('meta');
  const row = await vraag(m.get('changesSinceExport'));
  const was = (row && row.value) || 0;
  if (!was && by > 0) m.put({ key: 'firstChangeAt', value: new Date().toISOString() });
  m.put({ key: 'changesSinceExport', value: Math.max(0, was + by) });
}

const DAG = 86400000;

/**
 * Hoe staat het met de back-up?
 * @returns {{changes:number, lastExportAt:?string, days:number, nodig:boolean}}
 *   days telt vanaf de laatste back-up, of - als die er nooit was - vanaf de eerste
 *   onopgeslagen wijziging.
 */
export async function backupStatus({ drempel = 3, dagen = 7 } = {}) {
  const [changes, lastExportAt, firstChangeAt] = await Promise.all([
    meta('changesSinceExport', 0), meta('lastExportAt'), meta('firstChangeAt'),
  ]);
  const peil = lastExportAt || firstChangeAt;
  const days = peil ? Math.max(0, Math.floor((Date.now() - new Date(peil).getTime()) / DAG)) : 0;
  return {
    changes,
    lastExportAt,
    days,
    nodig: changes > 0 && (changes >= drempel || days >= dagen),
  };
}

const ALLES = ['owned', 'photos', 'meta'];

/** Zet een munt in je verzameling. Stond hij er al, dan verandert er niets. */
export function addOwned(coinId) {
  return transactie(ALLES, 'readwrite', async (s) => {
    if (await vraag(s('owned').get(coinId))) return;
    s('owned').put({ coinId, ownedAt: new Date().toISOString(), note: '', photoId: null });
    await tel(s);
  });
}

/**
 * Haalt een munt uit je verzameling en geeft terug wat er weg is - inclusief notitie
 * en foto - zodat restoreOwned() het ongedaan kan maken.
 */
export function removeOwned(coinId) {
  return transactie(ALLES, 'readwrite', async (s) => {
    const row = await vraag(s('owned').get(coinId));
    if (!row) return null;
    const photo = row.photoId ? await vraag(s('photos').get(row.photoId)) : null;
    if (row.photoId) s('photos').delete(row.photoId);
    s('owned').delete(coinId);
    await tel(s);
    return { row, photo: photo || null };
  });
}

export function restoreOwned(weg) {
  return transactie(ALLES, 'readwrite', async (s) => {
    if (weg.photo) s('photos').put(weg.photo);
    s('owned').put(weg.row);
    await tel(s, -1);
  });
}

/**
 * Past velden aan van een munt die je hebt. Bestaat de regel niet (meer), of verandert er
 * niets, dan gebeurt er ook niets - anders zou een notitieveld dat na het verwijderen nog
 * wordt weggeschreven de munt stilletjes terugzetten.
 */
function wijzig(coinId, velden) {
  return transactie(ALLES, 'readwrite', async (s) => {
    const row = await vraag(s('owned').get(coinId));
    if (!row) return null;
    if (Object.entries(velden).every(([k, v]) => row[k] === v)) return row;
    Object.assign(row, velden);
    s('owned').put(row);
    await tel(s);
    return row;
  });
}

export const setNote = (coinId, note) => wijzig(coinId, { note });
export const setCount = (coinId, count) => wijzig(coinId, { count: Math.max(1, count) });

/** Bewaart een eigen foto bij een munt, of verwijdert hem als blob leeg is. */
export function setPhoto(coinId, blob) {
  return transactie(ALLES, 'readwrite', async (s) => {
    const row = await vraag(s('owned').get(coinId));
    if (!row) return null;
    if (row.photoId) s('photos').delete(row.photoId);
    row.photoId = null;
    if (blob) {
      row.photoId = coinId + '-' + Date.now().toString(36);
      s('photos').put({ id: row.photoId, blob, createdAt: new Date().toISOString() });
    }
    s('owned').put(row);
    await tel(s);
    return row;
  });
}

export async function photoUrl(photoId) {
  if (!photoId) return null;
  const row = await get('photos', photoId);
  return row ? URL.createObjectURL(row.blob) : null;
}

/**
 * Verhuist gegevens van een oud munt-id naar het huidige, volgens data/aliases.json.
 * @param {(id:string)=>string} huidig
 */
export function migreerIds(huidig) {
  return transactie(['owned'], 'readwrite', async (s) => {
    const rows = await vraag(s('owned').getAll());
    const bekend = new Set(rows.map((r) => r.coinId));
    let n = 0;
    for (const row of rows) {
      const nieuw = huidig(row.coinId);
      if (nieuw === row.coinId || bekend.has(nieuw)) continue;
      s('owned').delete(row.coinId);
      s('owned').put({ ...row, coinId: nieuw });
      bekend.add(nieuw);
      n += 1;
    }
    return n;
  });
}

/** Vraagt de browser om deze opslag niet zomaar op te ruimen. */
export async function requestPersistence() {
  if (!navigator.storage || !navigator.storage.persist) return null;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

export async function storageEstimate() {
  if (!navigator.storage || !navigator.storage.estimate) return null;
  return navigator.storage.estimate();
}

// ---- back-up ----------------------------------------------------------------

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const fr = new FileReader();
  fr.onload = () => resolve(fr.result);
  fr.onerror = () => reject(fr.error);
  fr.readAsDataURL(blob);
});

async function dataUrlToBlob(dataUrl) {
  if (!/^data:image\//.test(dataUrl)) throw new Error('geen afbeelding');
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function exportBackup() {
  const [owned, photos] = await Promise.all([all('owned'), all('photos')]);
  const encoded = [];
  for (const p of photos) {
    encoded.push({ id: p.id, createdAt: p.createdAt, data: await blobToDataUrl(p.blob) });
  }
  return {
    app: 'muntenmap',
    schema: SCHEMA,
    exportedAt: new Date().toISOString(),
    owned,
    photos: encoded,
  };
}

/** Leest en controleert de tekst van een back-upbestand, zonder iets op te slaan. */
export function leesBackup(tekst) {
  let data;
  try {
    data = JSON.parse(tekst);
  } catch {
    throw new Error('Dit bestand is geen leesbare back-up. Is het compleet gedownload?');
  }
  if (!data || data.app !== 'muntenmap' || !Array.isArray(data.owned)) {
    throw new Error('Dit lijkt geen back-up van Muntenmap te zijn.');
  }
  if (data.schema > SCHEMA) {
    throw new Error('Deze back-up komt uit een nieuwere versie van de app.');
  }
  data.owned = data.owned.filter((r) => r && typeof r.coinId === 'string' && r.coinId);
  data.photos = (Array.isArray(data.photos) ? data.photos : [])
    .filter((p) => p && typeof p.id === 'string' && typeof p.data === 'string');
  if (!data.exportedAt || Number.isNaN(Date.parse(data.exportedAt))) data.exportedAt = null;
  return data;
}

/**
 * Vervangt de verzameling door die uit een back-up (het resultaat van leesBackup).
 * Alles wat fout kan gaan gebeurt vóór het wissen, en wissen en terugzetten zitten in één
 * transactie: gaat er iets mis, dan blijft de oude verzameling staan zoals hij was.
 * @returns {Promise<{munten:number, fotosMislukt:number}>}
 */
export async function importBackup(data) {
  const fotos = [];
  let fotosMislukt = 0;
  for (const p of data.photos) {
    try {
      fotos.push({ id: p.id, createdAt: p.createdAt, blob: await dataUrlToBlob(p.data) });
    } catch {
      fotosMislukt += 1;                 // één kapotte foto mag de rest niet tegenhouden
    }
  }
  const heeftFoto = new Set(fotos.map((f) => f.id));

  await transactie(ALLES, 'readwrite', async (s) => {
    s('owned').clear();
    s('photos').clear();
    for (const row of data.owned) {
      s('owned').put({ ...row, photoId: heeftFoto.has(row.photoId) ? row.photoId : null });
    }
    for (const f of fotos) s('photos').put(f);
    s('meta').put({ key: 'changesSinceExport', value: 0 });
    s('meta').put({ key: 'firstChangeAt', value: null });
    // Wat er nu staat is precies dat bestand, dus dat is ook je laatste back-up.
    if (data.exportedAt) s('meta').put({ key: 'lastExportAt', value: data.exportedAt });
  });
  return { munten: data.owned.length, fotosMislukt };
}

export function markExported() {
  return transactie(['meta'], 'readwrite', async (s) => {
    s('meta').put({ key: 'lastExportAt', value: new Date().toISOString() });
    s('meta').put({ key: 'changesSinceExport', value: 0 });
    s('meta').put({ key: 'firstChangeAt', value: null });
  });
}

export function wipe() {
  return transactie(ALLES, 'readwrite', async (s) => {
    s('owned').clear();
    s('photos').clear();
    s('meta').put({ key: 'changesSinceExport', value: 0 });
    s('meta').put({ key: 'firstChangeAt', value: null });
  });
}
