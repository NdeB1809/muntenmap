// Kleine bouwstenen die alle schermen delen.

import { setOwned, requestPersistence } from './db.js';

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

export const flagSrc = (code) => `img/flag/${code.toLowerCase()}.svg`;

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

/**
 * Eén munt in een raster.
 * @param {object} coin
 * @param {boolean} have
 * @param {{showFlag?:boolean, label?:string, onToggle?:function}} opts
 */
export function coinTile(coin, have, opts = {}) {
  const disc = el('div', { class: 'coin-disc' });

  if (coin.imageUrl) {
    disc.append(el('img', {
      src: `img/thumb/${coin.image}.webp`,
      alt: '',
      loading: 'lazy',
      decoding: 'async',
      width: 240,
      height: 240,
    }));
  } else {
    disc.append(el('div', { class: 'coin-none', text: 'afbeelding volgt' }));
  }

  const tile = el('a', {
    class: 'coin' + (have ? ' have' : ''),
    href: `#/munt/${coin.id}`,
    'aria-label': `${coin.issuerName} ${coin.yearLabel}: ${coin.title}. ${have ? 'In bezit.' : 'Nog niet in bezit.'}`,
  });

  // Aan- of afvinken zonder de munt te openen: dat scheelt twee schermwissels per
  // munt als je een hele lade aan het invoeren bent.
  const quick = el('button', {
    class: 'quick',
    type: 'button',
    html: have ? CHECK : PLUS,
    title: have ? 'Uit mijn verzameling halen' : 'Aan mijn verzameling toevoegen',
    'aria-label': have ? `${coin.title} uit mijn verzameling halen` : `${coin.title} aan mijn verzameling toevoegen`,
    'aria-pressed': String(have),
    onclick: async (e) => {
      e.preventDefault();
      e.stopPropagation();
      have = !have;
      quick.innerHTML = have ? CHECK : PLUS;
      quick.setAttribute('aria-pressed', String(have));
      quick.title = have ? 'Uit mijn verzameling halen' : 'Aan mijn verzameling toevoegen';
      tile.classList.toggle('have', have);
      await setOwned(coin.id, have);
      if (have) requestPersistence();
      toast(have ? `${coin.title} toegevoegd` : `${coin.title} verwijderd`);
      document.dispatchEvent(new CustomEvent('collection-changed'));
      if (opts.onToggle) opts.onToggle(coin.id, have);
    },
  });

  const label = el('div', { class: 'coin-label' });
  if (opts.showFlag) label.append(el('img', { class: 'coin-flag', src: flagSrc(coin.issuer), alt: '' }));
  label.append(el('span', { class: 'coin-year', text: coin.type === 'regular' ? 'regulier' : coin.year }));
  label.append(document.createTextNode(' ' + (opts.label || coin.title)));

  tile.append(el('div', { class: 'coin-head' }, disc, quick), label);
  return tile;
}

/**
 * @param {object[]} list
 * @param {Set<string>} owned
 * @param {{showFlag?:boolean, wide?:boolean, style?:'album'|'bright', onToggle?:function}} opts
 */
export function coinGrid(list, owned, opts = {}) {
  const grid = el('div', {
    class: 'coin-grid' + (opts.wide ? ' wide' : '') + (opts.style ? ' ' + opts.style : ''),
  });
  for (const c of list) grid.append(coinTile(c, owned.has(c.id), opts));
  return grid;
}

export function bar(have, total, cls = '') {
  const pct = total ? Math.round((have / total) * 100) : 0;
  return el('div', { class: 'bar' + (have === total && total ? ' done' : '') + (cls ? ' ' + cls : '') },
    el('i', { style: `width:${pct}%` }));
}

let toastTimer = null;
export function toast(message) {
  const old = document.querySelector('.toast');
  if (old) old.remove();
  clearTimeout(toastTimer);
  const node = el('div', { class: 'toast', role: 'status', text: message });
  document.body.append(node);
  toastTimer = setTimeout(() => node.remove(), 2600);
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function formatMintage(coin) {
  if (coin.mintage) return coin.mintage.toLocaleString('nl-NL') + ' stuks';
  return coin.mintageText || '';
}
