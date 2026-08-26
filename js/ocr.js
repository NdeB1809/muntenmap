// Tekst van een muntfoto lezen, om land en jaartal te raden.
//
// Dit is een hulpmiddel, geen muntherkenning: het leest letters en cijfers, het
// kijkt niet naar het ontwerp. Werkt goed op een scherpe foto bij daglicht, en
// slecht op een sleetse munt in een donkere ruimte. De uitkomst is dan ook een
// voorzet die je zelf kunt overrulen.
//
// Twee dingen maken het verschil op munten:
//
// 1. Voorbewerking. Een munt is glimmend metaal met weinig contrast tussen de
//    letters en de ondergrond. Grijswaarden plus contrastrekking helpen enorm.
// 2. Het uitrollen van de rand. Op een munt loopt de tekst in een cirkel, terwijl
//    OCR alleen horizontale regels leest. Daarom zetten we de ring om naar een
//    rechte strook (poolcoordinaten): daarna staat het randschrift wel horizontaal.
//    Het middenveld lezen we apart, want daar staat het jaartal meestal recht.
//
// Tesseract wordt pas bij het eerste gebruik gedownload (bijna 9 MB) en daarna
// door de service worker bewaard.

const VENDOR = 'vendor/tesseract/';
const MIN_YEAR = 1999;
const MAX_YEAR = new Date().getFullYear() + 1;

// Wat er op de nationale zijde staat, per land. Alleen Latijns schrift: Griekse en
// Bulgaarse opschriften kan deze taalmodule niet lezen (zie leesbaarheid hieronder).
const INSCRIPTIONS = {
  AD: ['ANDORRA'],
  AT: ['REPUBLIK OSTERREICH', 'OSTERREICH'],
  BE: ['BELGIE', 'BELGIQUE', 'BELGIEN'],
  CY: ['KIBRIS', 'KYPROS'],
  DE: ['BUNDESREPUBLIK DEUTSCHLAND', 'DEUTSCHLAND'],
  EE: ['EESTI'],
  ES: ['ESPANA'],
  FI: ['SUOMI', 'FINLAND'],
  FR: ['REPUBLIQUE FRANCAISE'],
  HR: ['REPUBLIKA HRVATSKA', 'HRVATSKA'],
  IE: ['EIRE', 'HIBERNIA'],
  IT: ['REPUBBLICA ITALIANA'],
  LT: ['LIETUVA'],
  LU: ['LETZEBUERG', 'LUXEMBOURG'],
  LV: ['LATVIJA'],
  MC: ['MONACO'],
  MT: ['MALTA'],
  NL: ['NEDERLANDEN', 'NEDERLAND'],
  PT: ['PORTUGAL'],
  SI: ['SLOVENIJA'],
  SK: ['SLOVENSKA REPUBLIKA', 'SLOVENSKO'],
  SM: ['SAN MARINO'],
  VA: ['CITTA DEL VATICANO', 'VATICANO'],
};

/** Landen waarvan het opschrift niet in Latijns schrift staat. */
export const UNREADABLE = { GR: 'Grieks schrift', BG: 'cyrillisch schrift' };

let workerPromise = null;

/** Laadt tesseract.js eenmalig en houdt de worker daarna warm. */
function getWorker(onProgress) {
  if (workerPromise) return workerPromise;
  workerPromise = (async () => {
    if (!window.Tesseract) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = VENDOR + 'tesseract.min.js';
        s.onload = resolve;
        s.onerror = () => reject(new Error('De tekstlezer kon niet worden gedownload.'));
        document.head.append(s);
      });
    }
    const abs = (f) => new URL(VENDOR + f, document.baseURI).href;
    const worker = await window.Tesseract.createWorker('eng', 1, {
      workerPath: abs('worker.min.js'),
      corePath: new URL(VENDOR, document.baseURI).href,
      langPath: new URL(VENDOR, document.baseURI).href,
      gzip: false,                       // onze eng.traineddata is niet gecomprimeerd
      logger: (m) => {
        if (onProgress && m.status) onProgress(m.status, m.progress || 0);
      },
    });
    await worker.setParameters({
      // Munttekst staat verspreid over het vlak, niet in alinea's.
      tessedit_pageseg_mode: '11',
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ',
    });
    return worker;
  })().catch((err) => {
    workerPromise = null;                // volgende poging mag opnieuw
    throw err;
  });
  return workerPromise;
}

/** Bestand -> canvas, verkleind en met opgerekt contrast. */
async function prepare(file, size = 1600) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  // Grijswaarden, daarna het histogram oprekken tussen de 5e en 95e percentiel.
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const g = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
    px[i] = px[i + 1] = px[i + 2] = g;
    hist[g]++;
  }
  const total = px.length / 4;
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.05) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.05) { hi = v; break; } }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < px.length; i += 4) {
    const g = Math.max(0, Math.min(255, ((px[i] - lo) * 255) / span)) | 0;
    px[i] = px[i + 1] = px[i + 2] = g;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Rolt de ring van de munt uit tot een rechte strook, zodat randschrift horizontaal
 * staat. rInner/rOuter zijn fracties van de halve beeldbreedte.
 */
function unwrapRing(source, rInner = 0.42, rOuter = 0.78, scale = 2) {
  const cx = source.width / 2;
  const cy = source.height / 2;
  const rMax = Math.min(cx, cy);
  const bandH = Math.round(rMax * (rOuter - rInner) * scale);
  const bandW = Math.round(2 * Math.PI * rMax * scale);

  const src = source.getContext('2d', { willReadFrequently: true })
    .getImageData(0, 0, source.width, source.height);
  const out = document.createElement('canvas');
  out.width = bandW;
  out.height = bandH;
  const octx = out.getContext('2d');
  const dst = octx.createImageData(bandW, bandH);

  for (let y = 0; y < bandH; y++) {
    // buitenrand bovenaan, zodat de letters rechtop staan
    const r = rMax * rOuter - (y / bandH) * rMax * (rOuter - rInner);
    for (let x = 0; x < bandW; x++) {
      const a = (x / bandW) * 2 * Math.PI - Math.PI / 2;
      const sx = Math.round(cx + r * Math.cos(a));
      const sy = Math.round(cy + r * Math.sin(a));
      const di = (y * bandW + x) * 4;
      if (sx < 0 || sy < 0 || sx >= source.width || sy >= source.height) {
        dst.data[di] = dst.data[di + 1] = dst.data[di + 2] = 255;
        dst.data[di + 3] = 255;
        continue;
      }
      const si = (sy * source.width + sx) * 4;
      dst.data[di] = src.data[si];
      dst.data[di + 1] = src.data[si + 1];
      dst.data[di + 2] = src.data[si + 2];
      dst.data[di + 3] = 255;
    }
  }
  octx.putImageData(dst, 0, 0);
  return out;
}

/** Snijdt het middenveld uit; daar staat het jaartal meestal rechtop. */
function centre(source) {
  const r = Math.min(source.width, source.height) * 0.34;
  const out = document.createElement('canvas');
  out.width = out.height = Math.round(r * 2);
  out.getContext('2d').drawImage(
    source,
    source.width / 2 - r, source.height / 2 - r, r * 2, r * 2,
    0, 0, out.width, out.height,
  );
  return out;
}

const norm = (s) => s.toUpperCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Aantal tekenverschillen tussen twee woorden, tot een maximum. */
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    if (Math.min(...row) > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

/**
 * Zoekt een opschrift terug in de gelezen tekst.
 *
 * OCR op munten maakt voorspelbare fouten: het zet spaties tussen lettergroepen
 * ("SLOWEN SKO"), en verwart letters met een vergelijkbare vorm (V/W, E/B, I/1).
 * Daarom vergelijken we zonder spaties en staan we een paar tekenverschillen toe,
 * afhankelijk van de lengte van het woord.
 */
function bestMatch(hay, needle) {
  const tol = needle.length >= 13 ? 3 : needle.length >= 8 ? 2 : needle.length >= 5 ? 1 : 0;
  if (hay.includes(needle)) return { d: 0, tol };
  if (!tol) return null;
  let beste = tol + 1;
  for (let i = 0; i < hay.length; i++) {
    for (let len = needle.length - tol; len <= needle.length + tol; len++) {
      if (i + len > hay.length) break;
      const d = distance(hay.slice(i, i + len), needle, tol);
      if (d < beste) beste = d;
      if (!beste) break;
    }
    if (!beste) break;
  }
  return beste <= tol ? { d: beste, tol } : null;
}

function matchCountries(text) {
  const hay = norm(text).replace(/ /g, '');
  const found = [];
  for (const [code, words] of Object.entries(INSCRIPTIONS)) {
    let raak = null;
    for (const w of words) {
      const m = bestMatch(hay, w.replace(/ /g, ''));
      if (m && (!raak || m.d < raak.d)) raak = { code, term: w, d: m.d, exact: m.d === 0 };
    }
    if (raak) found.push(raak);
  }
  // Bij meerdere kandidaten wint de match met de minste tekenverschillen.
  found.sort((a, b) => a.d - b.d);
  if (found.length > 1 && found[0].d < found[1].d) return [found[0]];
  return found.filter((f) => f.d === found[0].d).slice(0, 3);
}

function matchYears(text) {
  // "20 15" is hetzelfde jaartal als "2015": spaties tussen cijfers weghalen.
  const plakt = norm(text).replace(/(\d)\s+(?=\d)/g, '$1');
  const jaren = new Set();
  for (const run of plakt.match(/\d+/g) || []) {
    for (let i = 0; i + 4 <= run.length; i++) {
      // Alleen hele getallen, of het begin of eind van een reeks: midden uit een
      // lange cijferbrij komen te veel valse jaartallen.
      if (run.length > 4 && i !== 0 && i + 4 !== run.length) continue;
      const y = Number(run.slice(i, i + 4));
      if (y >= MIN_YEAR && y <= MAX_YEAR) jaren.add(y);
    }
  }
  return [...jaren].sort();
}

/**
 * Leest een muntfoto.
 * @returns {{text:string, years:number[], countries:object[], ms:number}}
 */
export async function read(file, onProgress = () => {}) {
  const started = Date.now();
  onProgress('voorbereiden', 0);
  const full = await prepare(file);

  onProgress('tekstlezer laden', 0);
  const worker = await getWorker(onProgress);

  onProgress('midden van de munt lezen', 0);
  await worker.setParameters({ tessedit_pageseg_mode: '11' });   // verspreide tekst
  const stukken = [(await worker.recognize(centre(full))).data.text || ''];

  // De landnaam staat bij het ene ontwerp vlak langs de rand van de binnenschijf en
  // bij het andere wat verder naar binnen. Daarom rollen we twee banden uit.
  await worker.setParameters({ tessedit_pageseg_mode: '7' });    // een enkele regel
  for (const band of [[0.42, 0.78], [0.28, 0.60]]) {
    onProgress('rand uitrollen en lezen', 0);
    stukken.push((await worker.recognize(unwrapRing(full, band[0], band[1]))).data.text || '');
  }

  const text = stukken.join(' \n ');
  return {
    text: text.replace(/\s+/g, ' ').trim(),
    years: matchYears(text),
    countries: matchCountries(text),
    ms: Date.now() - started,
  };
}

/** Ruimt de worker op; de gedownloade bestanden blijven in de cache staan. */
export async function release() {
  if (!workerPromise) return;
  try { (await workerPromise).terminate(); } catch { /* al weg */ }
  workerPromise = null;
}
