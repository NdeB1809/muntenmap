// Router en opstart. Elk scherm bouwt zijn inhoud op in een los element; pas als dat klaar
// is komt het in <main id="view">. Zo zie je nooit een half scherm, en kan een traag scherm
// nooit over een scherm heen vallen dat je daarna hebt geopend.

import * as cat from './catalog.js';
import * as db from './db.js';
import * as album from './views/album.js';
import * as detail from './views/detail.js';
import * as instellingen from './views/instellingen.js';
import * as mijn from './views/mijn.js';
import * as stats from './views/stats.js';
import * as zoek from './views/zoek.js';
import { el, leeg, toast } from './ui.js';

const view = document.getElementById('view');
const titleEl = document.getElementById('title');
const subtitleEl = document.getElementById('subtitle');
const backBtn = document.getElementById('back');
const progressEl = document.getElementById('appProgress');
const banner = document.getElementById('backupBanner');

// Na hoeveel wijzigingen we om een back-up vragen, en na hoeveel dagen ook bij
// minder wijzigingen. Dat tweede is er omdat iOS de opslag mag opruimen van een app
// die zeven dagen niet geopend is; wie eens per maand iets toevoegt haalt de teller
// anders nooit en loopt juist het meeste risico.
const NUDGE = { drempel: 3, dagen: 7 };

const SCHERMEN = {
  album: { tab: 'album', view: album.countries },
  land: { tab: 'album', view: album.country, terug: () => '#/album' },
  munt: {
    tab: 'album',
    view: detail.view,
    terug: (id) => { const c = cat.byId(id); return c ? `#/land/${c.issuer}` : '#/album'; },
  },
  mijn: { tab: 'mijn', view: mijn.view },
  zoek: { tab: 'zoek', view: zoek.view },
  stats: { tab: 'stats', view: stats.view },
  instellingen: { tab: 'instellingen', view: instellingen.view },
};

/** '#/land/NL' -> ['land', 'NL'] */
function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((p) => {
    try { return decodeURIComponent(p); } catch { return p; }
  });
  return SCHERMEN[parts[0]] ? parts : ['album'];
}

function setHead(title, subtitle, deel) {
  titleEl.textContent = title;
  subtitleEl.textContent = subtitle || '';
  progressEl.hidden = deel === undefined;
  if (deel !== undefined) progressEl.firstElementChild.style.width = `${deel * 100}%`;
}

function markTab(name) {
  for (const a of document.querySelectorAll('.tabbar a')) {
    if (a.dataset.tab === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

// ---- terug naar dezelfde plek ----------------------------------------------
// Elke stap in de geschiedenis krijgt een nummer. Kom je er terug, dan zetten we de pagina
// weer op de hoogte waar je was; zonder dit begin je na elke bekeken munt bovenaan.

history.scrollRestoration = 'manual';
const hoogtes = new Map();
let stap = null;          // nummer van het scherm dat nu in beeld is
let teller = 0;
let vervang = false;      // de volgende navigatie neemt de plaats in van de huidige

/** Bladeren tussen munten: vervangt het scherm, zodat 'terug' naar het raster gaat. */
export function vervangRoute(hash) {
  vervang = true;
  location.replace(hash);
}
document.addEventListener('vervang-route', (e) => vervangRoute(e.detail));

function bepaalStap() {
  const s = history.state;
  if (s && s.stap !== undefined) {
    teller = Math.max(teller, s.stap);
    return s.stap;
  }
  const n = vervang && stap !== null ? stap : (stap === null ? 0 : (teller = stap + 1));
  // Alles voorbij dit punt is een afgebroken tak van de geschiedenis.
  if (!vervang) for (const k of hoogtes.keys()) if (k >= n) hoogtes.delete(k);
  if (vervang) hoogtes.delete(n);            // een andere munt begint gewoon bovenaan
  history.replaceState({ stap: n }, '');
  return n;
}

backBtn.addEventListener('click', () => {
  if (stap > 0) { history.back(); return; }
  const [screen, arg] = route();                // rechtstreeks geopend: een niveau omhoog
  const { terug } = SCHERMEN[screen];
  vervangRoute(terug ? terug(arg) : '#/album');
});

// ---- tekenen ----------------------------------------------------------------

let beurt = 0;
let opruimen = null;      // laat het huidige scherm nog openstaand werk wegschrijven
let vorigeRoute = [];

const rustig = matchMedia('(prefers-reduced-motion: reduce)');

const schijfVan = (node, id) => {
  const tile = id && node.querySelector(`[data-id="${CSS.escape(id)}"] .coin-disc`);
  if (!tile) return null;
  const r = tile.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight ? tile : null;
};

/** Wisselt het scherm; een munt die je opent groeit vanuit het raster naar het midden. */
function wisselScherm(plaats, screen, arg) {
  const [was, wasArg] = vorigeRoute;
  const heen = screen === 'munt' && was !== 'munt';
  const terug = was === 'munt' && screen !== 'munt';
  if (!document.startViewTransition || rustig.matches || document.hidden || !(heen || terug)) {
    plaats();
    return;
  }
  const oud = heen ? schijfVan(view, arg) : view.querySelector('.hero-coin');
  if (oud) oud.style.viewTransitionName = 'munt';
  let nieuw = null;
  const t = document.startViewTransition(() => {
    if (oud) oud.style.viewTransitionName = '';
    plaats();
    nieuw = heen ? view.querySelector('.hero-coin') : schijfVan(view, wasArg);
    if (oud && nieuw) nieuw.style.viewTransitionName = 'munt';
  });
  t.ready.catch(() => {});
  t.finished.catch(() => {}).then(() => { if (nieuw) nieuw.style.viewTransitionName = ''; });
}

/** @param {{zelfde?:boolean}} opts  zelfde: hetzelfde scherm verversen, op dezelfde hoogte */
async function render({ zelfde = false } = {}) {
  const mijnBeurt = ++beurt;
  if (stap !== null) hoogtes.set(stap, window.scrollY);
  if (!zelfde) stap = bepaalStap();
  vervang = false;

  const [screen, arg] = route();
  const scherm = SCHERMEN[screen];

  // Eerst wegschrijven wat nog openstaat, zodat het nieuwe scherm dat al meeneemt.
  const vorigeOpruimen = opruimen;
  opruimen = null;
  if (vorigeOpruimen) await vorigeOpruimen();

  let root = el('div', {});
  let hoofd = [''];
  let inBeeld = false;
  let ruim = null;
  try {
    ruim = await scherm.view(root, (...args) => {
      hoofd = args;
      if (inBeeld && mijnBeurt === beurt) setHead(...args);
    }, arg);
  } catch (err) {
    console.error(err);
    hoofd = ['Er ging iets mis'];
    root = el('div', {}, leeg('Dit scherm kon niet worden geopend: ' + err.message));
  }
  if (mijnBeurt !== beurt) return;               // intussen is er een ander scherm gekozen

  opruimen = typeof ruim === 'function' ? ruim : null;
  wisselScherm(() => {
    view.replaceChildren(root);
    setHead(...hoofd);
    inBeeld = true;
    backBtn.hidden = !scherm.terug;
    markTab(scherm.tab);
    window.scrollTo(0, hoogtes.get(stap) || 0);
  }, screen, arg);
  vorigeRoute = [screen, arg];
  updateBanner();
}

// ---- back-upmelding ---------------------------------------------------------

async function updateBanner() {
  const st = await db.backupStatus(NUDGE);
  const dismissed = sessionStorage.getItem('bannerDismissed') === '1';
  banner.hidden = !st.nodig || dismissed || route()[0] === 'instellingen';
  if (banner.hidden) return;

  const wat = st.changes === 1 ? '1 wijziging' : `${st.changes} wijzigingen`;
  banner.firstElementChild.textContent = st.days >= NUDGE.dagen
    ? (st.lastExportAt
      ? `${wat} sinds je laatste back-up, en die is al ${st.days} dagen oud.`
      : `${wat}, en nog geen back-up gemaakt.`)
    : `${wat} nog niet in een back-up.`;
}

banner.querySelector('[data-dismiss]').addEventListener('click', () => {
  sessionStorage.setItem('bannerDismissed', '1');
  banner.hidden = true;
});

// ---- opstart ----------------------------------------------------------------

window.addEventListener('hashchange', () => render());
document.addEventListener('rerender', () => render({ zelfde: true }));
document.addEventListener('collection-changed', updateBanner);
document.addEventListener('visibilitychange', () => { if (document.hidden && opruimen) opruimen(); });

// Nog eens op het actieve tabblad tikken brengt je naar boven.
document.getElementById('tabbar').addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (a && a.hash === location.hash) window.scrollTo({ top: 0, behavior: rustig.matches ? 'auto' : 'smooth' });
});

async function updates() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // Alleen melden als er al een versie draaide; bij de allereerste start valt er niets te verversen.
  let draaide = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    if (draaide) toast('Er staat een nieuwe versie klaar', { label: 'Nu gebruiken', doen: () => location.reload() });
    draaide = true;
  });
  try {
    const reg = await sw.register('sw.js');
    // Een app op het beginscherm blijft soms dagen open; kijk dan bij terugkomst nog eens.
    let laatst = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - laatst < 3600000) return;
      laatst = Date.now();
      reg.update().catch(() => {});
    });
  } catch (err) {
    console.warn('service worker niet geregistreerd:', err);
  }
}

async function start() {
  try {
    await cat.load();
  } catch (err) {
    console.error(err);
    view.replaceChildren(leeg('De muntcatalogus kon niet worden geladen. Controleer je verbinding.'),
      el('button', { class: 'btn btn-wide', type: 'button', text: 'Opnieuw proberen', onclick: () => location.reload() }));
    updates();
    return;
  }
  try {
    await db.migreerIds(cat.resolveId);
  } catch (err) {
    console.error(err);                          // render() hieronder meldt het als de opslag echt stuk is
  }
  if (!location.hash) history.replaceState(null, '', '#/album');
  await render();
  updates();
}

start();
