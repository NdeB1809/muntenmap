// Kleine bouwstenen die alle schermen delen.

import { addOwned, aantal, removeOwned, requestPersistence, restoreOwned } from './db.js';

export const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
};

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  check: svg('<path d="M5 13l4.5 4.5L19 7"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  min: svg('<path d="M5 12h14"/>'),
  links: svg('<path d="M15 5l-7 7 7 7"/>'),
  rechts: svg('<path d="M9 5l7 7-7 7"/>'),
  draai: svg('<path d="M20 11a8 8 0 0 0-14.5-3.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 3.5L20 15M20 20v-5h-5"/>'),
  kruis: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
};

export const flagSrc = (code) => `img/flag/${code.toLowerCase()}.svg`;
export const flag = (code, w = 32) => el('img', {
  class: 'flag', src: flagSrc(code), alt: '', width: w, height: Math.round((w * 2) / 3),
});

export const plural = (n, one, many) => `${n.toLocaleString('nl-NL')} ${n === 1 ? one : many}`;
export const kop = (tekst) => el('h2', { class: 'section-title', text: tekst });
export const leeg = (tekst) => el('p', { class: 'empty', text: tekst });

const meld = (naam) => document.dispatchEvent(new CustomEvent(naam));

/**
 * Zet een munt in de verzameling of haalt hem eruit, met een melding. Bij weghalen
 * gaan notitie en foto mee, dus dan staat er een knop om het terug te draaien.
 * @returns {Promise<boolean>} of je de munt nu hebt
 */
export async function wissel(coin, erbij) {
  try {
    if (erbij) {
      await addOwned(coin.id);
      requestPersistence();
      toast(`${coin.title} toegevoegd`);
    } else {
      const weg = await removeOwned(coin.id);
      toast(`${coin.title} verwijderd`, weg && {
        label: 'Ongedaan maken',
        doen: async () => {
          await restoreOwned(weg);
          meld('collection-changed');
          meld('rerender');
        },
      });
    }
  } catch (err) {
    console.error(err);
    toast('Opslaan is niet gelukt. Sluit de app en probeer het opnieuw.');
    return !erbij;
  }
  meld('collection-changed');
  return erbij;
}

/** De munten van het raster waar je vandaan kwam; het detailscherm bladert hierdoorheen. */
let reeks = [];
export const buren = (id) => {
  const i = reeks.indexOf(id);
  return i < 0 ? {} : { vorige: reeks[i - 1], volgende: reeks[i + 1], plek: i + 1, totaal: reeks.length };
};

/**
 * Eén munt in een raster.
 * @param {object} coin
 * @param {object|boolean} bezit  de regel uit de opslag, of true/false
 * @param {{showFlag?:boolean, onToggle?:function}} opts
 */
export function coinTile(coin, bezit, opts = {}) {
  let have = !!bezit;
  const n = have ? aantal(bezit === true ? {} : bezit) : 0;

  const disc = el('div', { class: 'coin-disc' }, coin.imageUrl
    ? el('img', { src: `img/thumb/${coin.image}.webp`, alt: '', loading: 'lazy', decoding: 'async', width: 240, height: 240 })
    : el('div', { class: 'coin-none', text: 'afbeelding volgt' }));

  const link = el('a', {
    class: 'coin-link',
    href: `#/munt/${coin.id}`,
    onclick: () => {
      const raster = tile.closest('main') || tile.parentNode;
      reeks = [...raster.querySelectorAll('.coin')].map((t) => t.dataset.id);
    },
  }, disc,
  el('div', { class: 'coin-label' },
    opts.showFlag && flag(coin.issuer, 15),
    el('span', { class: 'coin-year', text: coin.type === 'regular' ? 'regulier' : coin.year }),
    ' ' + coin.title));

  // Aan- of afvinken zonder de munt te openen: dat scheelt twee schermwissels per
  // munt als je een hele lade aan het invoeren bent.
  const quick = el('button', { class: 'quick', type: 'button' });
  const tile = el('div', { class: 'coin', dataset: { id: coin.id } }, link, quick,
    n > 1 && el('span', { class: 'coin-count', text: `${n}×`, title: `${n} exemplaren` }));

  const teken = () => {
    tile.classList.toggle('have', have);
    quick.innerHTML = have ? ICON.check : ICON.plus;
    quick.title = have ? 'Uit mijn verzameling halen' : 'Aan mijn verzameling toevoegen';
    quick.setAttribute('aria-label', `${coin.title}: ${quick.title.toLowerCase()}`);
    link.setAttribute('aria-label',
      `${coin.issuerName} ${coin.yearLabel}: ${coin.title}. ${have ? 'In bezit.' : 'Nog niet in bezit.'}`);
  };
  teken();

  quick.addEventListener('click', async () => {
    quick.disabled = true;
    have = !have;
    teken();                                   // meteen laten zien, opslaan volgt
    const nu = await wissel(coin, have);
    quick.disabled = false;
    if (nu !== have) { have = nu; teken(); return; }
    const badge = tile.querySelector('.coin-count');
    if (badge) badge.remove();
    if (opts.onToggle) opts.onToggle(coin.id, have);
  });
  return tile;
}

/**
 * @param {object[]} list
 * @param {Map<string,object>} owned  id -> regel uit de opslag
 * @param {{showFlag?:boolean, style?:'album'|'bright', onToggle?:function}} opts
 */
export function coinGrid(list, owned, opts = {}) {
  return el('div', { class: 'coin-grid' + (opts.style ? ' ' + opts.style : '') },
    list.map((c) => coinTile(c, owned.get(c.id), opts)));
}

/** Een rij kleine munten om doorheen te vegen. */
export function strip(list, onder = () => '') {
  return el('div', { class: 'strip' }, list.map((c) => {
    const tekst = onder(c);
    return el('a', {
      class: 'strip-item', href: `#/munt/${c.id}`, dataset: { id: c.id },
      'aria-label': `${c.issuerName} ${c.yearLabel}: ${c.title}`,
      onclick: () => { reeks = list.map((x) => x.id); },
    },
    el('div', { class: 'coin-disc owned' }, c.imageUrl
      ? el('img', { src: `img/thumb/${c.image}.webp`, alt: '', width: 72, height: 72, loading: 'lazy' })
      : el('div', { class: 'coin-none', text: c.issuer })),
    el('span', {}, flag(c.issuer, 15), tekst));
  }));
}

/** Keuzeknoppen waarvan er precies één aan staat. Geeft het element en een bijwerkfunctie. */
export function segment(opties, gekozen, kies) {
  const knoppen = new Map(opties.map(([key, label]) => [key, el('button', {
    type: 'button', text: label, 'aria-pressed': String(key === gekozen),
    onclick: () => {
      for (const [k, b] of knoppen) b.setAttribute('aria-pressed', String(k === key));
      kies(key);
    },
  })]));
  const node = el('div', { class: 'segment' }, [...knoppen.values()]);
  node.label = (key, tekst) => { knoppen.get(key).textContent = tekst; };
  return node;
}

export function bar(have, total) {
  const pct = total ? (have / total) * 100 : 0;
  return el('div', { class: 'bar' + (have === total && total ? ' done' : '') },
    el('i', { style: `width:${pct}%` }));
}

/** Percentage dat pas 100 aangeeft als het ook echt compleet is, en 0 alleen bij niets. */
export const procent = (have, total) => {
  if (!total || !have) return 0;
  return have === total ? 100 : Math.min(99, Math.max(1, Math.round((have / total) * 100)));
};

/** Voortgangsring met het percentage in het midden. */
export function ring(have, total, size = 92) {
  const r = 42;
  const omtrek = 2 * Math.PI * r;
  const deel = total ? have / total : 0;
  return el('div', { class: 'ring', style: `width:${size}px;height:${size}px`, html:
    `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}"/>`
    + (have ? `<circle class="vol" cx="50" cy="50" r="${r}" stroke-dasharray="${omtrek * deel} ${omtrek}"/>` : '')
    + `</svg><b>${procent(have, total)}<small>%</small></b>` });
}

/** Uitklapbaar blok voor wat je niet elke keer hoeft te zien. */
export const uitklap = (titel, ...inhoud) => el('details', { class: 'fold' },
  el('summary', {}, titel), el('div', { class: 'fold-body' }, ...inhoud));

let toastTimer = null;
/** @param {{label:string, doen:function}} [actie] */
export function toast(message, actie) {
  const old = document.querySelector('.toast');
  if (old) old.remove();
  clearTimeout(toastTimer);
  const node = el('div', { class: 'toast', role: 'status' }, el('span', { text: message }),
    actie && el('button', {
      type: 'button', text: actie.label,
      onclick: () => { node.remove(); actie.doen(); },
    }));
  document.body.append(node);
  toastTimer = setTimeout(() => node.remove(), actie ? 7000 : 2600);
}

export function formatMintage(coin) {
  if (coin.mintage) return coin.mintage.toLocaleString('nl-NL') + ' stuks';
  return coin.mintageText || '';
}
