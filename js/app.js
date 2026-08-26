// Router en opstart. Alle schermen tekenen zichzelf in <main id="view">.

import * as cat from './catalog.js';
import * as db from './db.js';
import * as album from './views/album.js';
import * as detail from './views/detail.js';
import * as instellingen from './views/instellingen.js';
import * as mijn from './views/mijn.js';
import * as stats from './views/stats.js';
import * as zoek from './views/zoek.js';
import { el } from './ui.js';

const view = document.getElementById('view');
const titleEl = document.getElementById('title');
const subtitleEl = document.getElementById('subtitle');
const backBtn = document.getElementById('back');
const progressEl = document.getElementById('appProgress');
const progressText = document.getElementById('appProgressText');
const banner = document.getElementById('backupBanner');

// Na hoeveel wijzigingen we om een back-up vragen, en na hoeveel dagen ook bij
// minder wijzigingen. Dat tweede is er omdat iOS de opslag mag opruimen van een app
// die zeven dagen niet geopend is; wie eens per maand iets toevoegt haalt de teller
// anders nooit en loopt juist het meeste risico.
const NUDGE = { drempel: 3, dagen: 7 };

function setHead(title, subtitle, progress) {
  titleEl.textContent = title;
  subtitleEl.textContent = subtitle || '';
  if (progress) {
    progressText.textContent = progress;
    progressEl.hidden = false;
  } else {
    progressEl.hidden = true;
  }
}

/** '#/land/NL' -> ['land', 'NL'] */
function route() {
  const raw = location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean).map(decodeURIComponent);
  return parts.length ? parts : ['album'];
}

const TAB_OF = { album: 'album', land: 'album', munt: 'album', mijn: 'mijn', zoek: 'zoek', stats: 'stats', instellingen: 'instellingen' };

function markTab(name) {
  for (const a of document.querySelectorAll('.tabbar a')) {
    a.toggleAttribute('aria-current', a.dataset.tab === name);
    if (a.dataset.tab === name) a.setAttribute('aria-current', 'page');
  }
}

let busy = false;

async function render() {
  if (busy) return;
  busy = true;
  const [screen, arg] = route();

  view.replaceChildren();
  backBtn.hidden = ['album', 'mijn', 'zoek', 'stats', 'instellingen'].includes(screen);
  markTab(TAB_OF[screen] || 'album');
  window.scrollTo(0, 0);

  try {
    if (screen === 'land') await album.country(view, setHead, (arg || '').toUpperCase());
    else if (screen === 'munt') await detail.view(view, setHead, arg);
    else if (screen === 'mijn') await mijn.view(view, setHead);
    else if (screen === 'zoek') await zoek.view(view, setHead);
    else if (screen === 'stats') await stats.view(view, setHead);
    else if (screen === 'instellingen') await instellingen.view(view, setHead);
    else await album.countries(view, setHead);
  } catch (err) {
    console.error(err);
    view.replaceChildren(el('p', { class: 'empty', text: 'Er ging iets mis bij het openen van dit scherm: ' + err.message }));
  } finally {
    busy = false;
  }
  updateBanner();
}

async function updateBanner() {
  const st = await db.backupStatus(NUDGE);
  const dismissed = sessionStorage.getItem('bannerDismissed') === '1';
  const show = st.nodig && !dismissed && route()[0] !== 'instellingen';
  banner.hidden = !show;
  if (!show) return;

  const wat = st.changes === 1 ? '1 wijziging' : `${st.changes} wijzigingen`;
  banner.firstElementChild.textContent = st.days >= NUDGE.dagen
    ? (st.lastExportAt
      ? `${wat} sinds je laatste back-up, en die is al ${st.days} dagen oud.`
      : `${wat} van ${st.days} dagen geleden, en nog geen back-up gemaakt.`)
    : `${wat} sinds je laatste back-up.`;
}

banner.querySelector('[data-dismiss]').addEventListener('click', () => {
  sessionStorage.setItem('bannerDismissed', '1');
  banner.hidden = true;
});

backBtn.addEventListener('click', () => history.back());
window.addEventListener('hashchange', render);
document.addEventListener('rerender', render);
document.addEventListener('collection-changed', updateBanner);

async function start() {
  try {
    await cat.load();
  } catch (err) {
    view.replaceChildren(el('p', { class: 'empty', text: 'De muntcatalogus kon niet worden geladen. Ververs de pagina.' }));
    console.error(err);
    return;
  }
  if (!location.hash) location.replace('#/album');
  await render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('service worker niet geregistreerd:', err));
  }
}

start();
