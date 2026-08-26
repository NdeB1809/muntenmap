// Persoonlijke gegevens in IndexedDB: welke munten je hebt, je notities en je eigen foto's.
// localStorage is hiervoor ongeschikt: dat kan alleen tekst en is beperkt tot enkele MB's.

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
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req && req.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const get = (store, key) => tx(store, 'readonly', (s) => s.get(key));
export const all = (store) => tx(store, 'readonly', (s) => s.getAll());
export const put = (store, value) => tx(store, 'readwrite', (s) => s.put(value));
export const del = (store, key) => tx(store, 'readwrite', (s) => s.delete(key));
export const clear = (store) => tx(store, 'readwrite', (s) => s.clear());

// ---- afgeleide hulpfuncties -------------------------------------------------

export async function meta(key, fallback = null) {
  const row = await get('meta', key);
  return row === undefined ? fallback : row.value;
}

export const setMeta = (key, value) => put('meta', { key, value });

/** Set met de ids van alle munten die je hebt. */
export async function ownedIds() {
  const rows = await all('owned');
  return new Set(rows.map((r) => r.coinId));
}

export async function ownedMap() {
  const rows = await all('owned');
  return new Map(rows.map((r) => [r.coinId, r]));
}

/**
 * Houdt bij hoeveel wijzigingen er zijn sinds de laatste back-up, en sinds wanneer.
 * Dat tweede is nodig omdat iOS de opslag van een app mag opruimen die zeven dagen
 * niet geopend is: bij weinig wijzigingen telt verstreken tijd zwaarder dan aantal.
 */
async function bumpChanges(by = 1) {
  const was = await meta('changesSinceExport', 0);
  if (!was) await setMeta('firstChangeAt', new Date().toISOString());
  const n = was + by;
  await setMeta('changesSinceExport', n);
  return n;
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
  const days = peil ? Math.floor((Date.now() - new Date(peil).getTime()) / DAG) : 0;
  return {
    changes,
    lastExportAt,
    days,
    nodig: changes > 0 && (changes >= drempel || days >= dagen),
  };
}

export async function setOwned(coinId, owned) {
  if (owned) {
    const existing = await get('owned', coinId);
    await put('owned', existing || { coinId, ownedAt: new Date().toISOString(), note: '', photoId: null });
  } else {
    const existing = await get('owned', coinId);
    if (existing && existing.photoId) await del('photos', existing.photoId);
    await del('owned', coinId);
  }
  await bumpChanges();
  return owned;
}

export async function setNote(coinId, note) {
  const row = (await get('owned', coinId)) || { coinId, ownedAt: new Date().toISOString(), photoId: null };
  row.note = note;
  await put('owned', row);
  await bumpChanges();
}

export async function setPhoto(coinId, blob) {
  const row = (await get('owned', coinId)) || { coinId, ownedAt: new Date().toISOString(), note: '' };
  if (row.photoId) await del('photos', row.photoId);
  if (blob) {
    const id = coinId + '-' + Date.now().toString(36);
    await put('photos', { id, blob, createdAt: new Date().toISOString() });
    row.photoId = id;
  } else {
    row.photoId = null;
  }
  await put('owned', row);
  await bumpChanges();
  return row.photoId;
}

export async function photoUrl(photoId) {
  if (!photoId) return null;
  const row = await get('photos', photoId);
  return row ? URL.createObjectURL(row.blob) : null;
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

export async function importBackup(data, { replace = true } = {}) {
  if (!data || data.app !== 'muntenmap' || !Array.isArray(data.owned)) {
    throw new Error('Dit lijkt geen back-up van Muntenmap te zijn.');
  }
  if (data.schema > SCHEMA) {
    throw new Error('Deze back-up komt uit een nieuwere versie van de app.');
  }
  if (replace) {
    await clear('owned');
    await clear('photos');
  }
  for (const row of data.owned) {
    if (row && row.coinId) await put('owned', row);
  }
  for (const p of data.photos || []) {
    if (p && p.id && p.data) await put('photos', { id: p.id, createdAt: p.createdAt, blob: await dataUrlToBlob(p.data) });
  }
  await setMeta('changesSinceExport', 0);
  await setMeta('firstChangeAt', null);
  return data.owned.length;
}

export async function markExported() {
  await setMeta('lastExportAt', new Date().toISOString());
  await setMeta('changesSinceExport', 0);
  await setMeta('firstChangeAt', null);
}

export async function wipe() {
  await clear('owned');
  await clear('photos');
  await setMeta('changesSinceExport', 0);
  await setMeta('firstChangeAt', null);
}
