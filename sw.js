// Service worker: maakt de app offline bruikbaar.
//
// SHELL_CACHE  de app zelf plus de catalogus en de vlaggen - klein, wordt bij
//              installatie volledig opgehaald.
// BULK_CACHE   muntafbeeldingen - worden gecachet zodra je ze bekijkt, of in een
//              keer via 'Alles offline beschikbaar maken' in het scherm Meer.
//
// Verhoog VERSION bij elke wijziging aan de app; oude caches worden dan opgeruimd.

const VERSION = 'v10';
const SHELL_CACHE = `muntenmap-shell-${VERSION}`;
const BULK_CACHE = 'muntenmap-bulk';   // muntfoto's

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/catalog.js',
  'js/db.js',
  'js/photo.js',
  'js/spec.js',
  'js/ui.js',
  'js/views/album.js',
  'js/views/mijn.js',
  'js/views/detail.js',
  'js/views/instellingen.js',
  'js/views/stats.js',
  'js/views/zoek.js',
  'data/coins.json',
  'data/aliases.json',
  'img/icon/icon.svg',
];

const FLAGS = ['ad', 'at', 'be', 'bg', 'cy', 'de', 'ee', 'es', 'fi', 'fr', 'gr', 'hr', 'ie', 'it',
  'lt', 'lu', 'lv', 'mc', 'mt', 'nl', 'pt', 'si', 'sk', 'sm', 'va'].map((c) => `img/flag/${c}.svg`);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // Bewust niet cache.addAll(): die mag uit de HTTP-cache van de browser putten,
    // en dan belandt er bij een versieophoging alsnog een oud bestand in de nieuwe
    // cache. Met cache 'reload' halen we gegarandeerd verse bestanden op.
    await Promise.all([...SHELL, ...FLAGS].map(async (url) => {
      const res = await fetch(url, { cache: 'reload' });
      // Ontbreekt er een bestand, dan gaat de installatie niet door en blijft de vorige
      // versie draaien. Een halve app zou zonder bereik niet meer openen.
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      await cache.put(url, res);
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Alles opruimen wat niet meer in gebruik is: zowel oude shell-versies als caches
    // die onder een vroegere naam zijn aangelegd. Zonder dit blijft bijvoorbeeld een
    // eerdere afbeeldingscache van tientallen MB voorgoed op het toestel staan.
    const houden = new Set([SHELL_CACHE, BULK_CACHE]);
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith('muntenmap-') && !houden.has(k))
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Groot en zelden gewijzigd: de muntfoto's. Die gaan naar een cache die niet meegaat
// in de versiewissel, zodat een app-update ze niet opnieuw laat downloaden.
const isBulk = (url) => url.pathname.includes('/img/thumb/')
  || url.pathname.includes('/img/full/');

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;    // laat ecb.europa.eu-links met rust
  if (req.cache === 'reload') return;                 // vraagt uitdrukkelijk om een vers bestand

  // Navigeren binnen de app: altijd de app shell teruggeven.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cached = await caches.match('index.html', { cacheName: SHELL_CACHE });
      if (cached) return cached;
      try {
        return await fetch(req);
      } catch {
        return new Response('Muntenmap is offline en nog niet geïnstalleerd.', {
          status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res.ok) {
        const kopie = res.clone();
        // waitUntil: anders mag de browser stoppen voordat de kopie is weggeschreven.
        event.waitUntil(caches.open(isBulk(url) ? BULK_CACHE : SHELL_CACHE)
          .then((cache) => cache.put(req, kopie)).catch(() => {}));
      }
      return res;
    } catch (err) {
      if (isBulk(url)) return new Response('', { status: 404 });
      throw err;
    }
  })());
});
