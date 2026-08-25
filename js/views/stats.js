// Voortgang: totalen, een schematische kaart van Europa en de stand per jaar.

import * as cat from '../catalog.js';
import { ownedIds, ownedMap } from '../db.js';
import { bar, el, flagSrc } from '../ui.js';

// Schematische kaart: elk land een even groot vakje op een ruwweg geografische
// plek. Bewust geen echte kaart - Vaticaanstad en Monaco zouden dan onzichtbaar
// zijn, terwijl je daar juist veel munten van hebt.
const MAP = [
  [null, null, null, null, 'FI', 'EE'],
  ['IE', 'NL', null, null, null, 'LV'],
  [null, 'BE', 'DE', null, 'SK', 'LT'],
  [null, 'LU', 'AT', 'SI', 'HR', null],
  ['PT', 'FR', 'IT', 'SM', 'GR', 'BG'],
  ['ES', 'AD', 'MC', 'VA', 'MT', 'CY'],
];

const EMPTY = [27, 25, 19];
const FULL = [217, 179, 80];

const mix = (t) => `rgb(${EMPTY.map((c, i) => Math.round(c + (FULL[i] - c) * t)).join(',')})`;

export async function view(root, setHead) {
  const [owned, rows] = await Promise.all([ownedIds(), ownedMap()]);
  const coins = cat.coins();
  const total = coins.length;
  const have = coins.filter((c) => owned.has(c.id)).length;
  const progress = cat.progressByCountry(owned);
  const complete = [...progress.values()].filter((p) => p.total && p.have === p.total).length;

  setHead('Voortgang', `${have} van ${total} munten`, `${Math.round((have / total) * 100)}%`);

  // -- kerncijfers
  root.append(el('div', { class: 'stat-row' },
    el('div', { class: 'stat' }, el('b', { text: have }), el('span', { text: 'in bezit' })),
    el('div', { class: 'stat' }, el('b', { text: total - have }), el('span', { text: 'nog te gaan' })),
    el('div', { class: 'stat' }, el('b', { text: `${complete}/${cat.issuers().length}` }), el('span', { text: 'landen compleet' }))));

  // -- kaart
  root.append(el('p', { class: 'section-title', text: 'Europa' }));
  const map = el('div', { class: 'map', style: `grid-template-columns:repeat(${MAP[0].length},1fr)` });
  for (const line of MAP) {
    for (const code of line) {
      if (!code) { map.append(el('div', {})); continue; }
      const p = progress.get(code);
      const t = p.total ? p.have / p.total : 0;
      map.append(el('a', {
        class: 'map-cell' + (t > 0.05 ? ' filled' : ''),
        href: `#/land/${code}`,
        style: t > 0.05 ? `background:${mix(t)}` : '',
        title: `${cat.issuer(code).name}: ${p.have} van ${p.total}`,
        'aria-label': `${cat.issuer(code).name}, ${p.have} van ${p.total} munten`,
      }, el('span', { text: code })));
    }
  }
  root.append(map, el('div', { class: 'legend' },
    el('span', { text: 'leeg' }), el('i', {}), el('span', { text: 'compleet' })));

  // -- laatst toegevoegd
  const recent = [...rows.values()]
    .filter((r) => r.ownedAt)
    .sort((a, b) => b.ownedAt.localeCompare(a.ownedAt))
    .slice(0, 6)
    .map((r) => cat.byId(r.coinId))
    .filter(Boolean);

  if (recent.length) {
    root.append(el('p', { class: 'section-title', text: 'Laatst toegevoegd' }));
    const list = el('div', { class: 'country-list' });
    for (const c of recent) {
      list.append(el('a', { class: 'country', href: `#/munt/${c.id}`, style: 'grid-template-columns:32px 1fr' },
        el('img', { src: flagSrc(c.issuer), alt: '', width: 32, height: 21 }),
        el('div', {},
          el('div', { class: 'country-name', text: c.title }),
          el('div', { class: 'country-sub', text: `${c.issuerName} · ${c.yearLabel}` }))));
    }
    root.append(list);
  }

  // -- per jaar
  root.append(el('p', { class: 'section-title', text: 'Herdenkingsmunten per jaar' }));
  const yearRows = el('div', { class: 'year-rows' });
  for (const [year, p] of cat.progressByYear(owned)) {
    yearRows.append(el('a', { class: 'year-row', href: `#/zoek` , onclick: () => {
      sessionStorage.setItem('zoekstate', JSON.stringify({ countries: [], years: [year], text: '' }));
    } },
      el('span', { text: year }),
      bar(p.have, p.total),
      el('b', { text: `${p.have}/${p.total}` })));
  }
  root.append(yearRows);
}
