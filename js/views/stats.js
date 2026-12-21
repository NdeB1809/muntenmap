// Voortgang: totalen, een schematische kaart van Europa en de stand per jaar.

import * as cat from '../catalog.js';
import { aantal, ownedMap } from '../db.js';
import { bar, el, flag, kop, plural, strip } from '../ui.js';
import { zoekOp } from './zoek.js';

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

const EMPTY = [34, 31, 24];
const FULL = [217, 179, 80];
const mix = (t) => `rgb(${EMPTY.map((c, i) => Math.round(c + (FULL[i] - c) * t)).join(',')})`;

export async function view(root, setHead) {
  const owned = await ownedMap();
  const coins = cat.coins();
  const total = coins.length;
  const mijn = coins.filter((c) => owned.has(c.id));
  const progress = cat.progressByCountry(owned);
  const landen = cat.issuers().map((iss) => ({ iss, ...progress.get(iss.code) }));
  const complete = landen.filter((p) => p.have === p.total).length;
  const dubbel = mijn.reduce((n, c) => n + aantal(owned.get(c.id)) - 1, 0);

  setHead('Voortgang', `${mijn.length} van ${total} munten`, mijn.length / total);

  // -- kerncijfers
  const stat = (getal, label) => el('div', { class: 'stat' }, el('b', { text: getal }), el('span', { text: label }));
  root.append(el('div', { class: 'stat-row' },
    stat(mijn.length, 'in bezit'),
    stat(total - mijn.length, 'nog te gaan'),
    stat(complete, complete === 1 ? 'land compleet' : 'landen compleet'),
    dubbel > 0 && stat(dubbel, 'dubbel')));

  // -- kaart
  const map = el('div', { class: 'map', style: `grid-template-columns:repeat(${MAP[0].length},1fr)` });
  for (const code of MAP.flat()) {
    if (!code) { map.append(el('div', {})); continue; }
    const p = progress.get(code);
    const t = p.total ? p.have / p.total : 0;
    map.append(el('a', {
      class: 'map-cell' + (t > 0.5 ? ' licht' : '') + (t === 1 ? ' vol' : ''),
      href: `#/land/${code}`,
      style: `background:${mix(t)}`,
      'aria-label': `${cat.issuer(code).name}, ${p.have} van ${p.total} munten`,
    }, el('b', { text: code }), el('span', { text: `${p.have}/${p.total}` })));
  }
  root.append(kop('Europa'), map);

  // -- waar ben je er bijna?
  const bijna = landen.filter((p) => p.have && p.have < p.total)
    .sort((a, b) => (a.total - a.have) - (b.total - b.have)).slice(0, 3);
  if (bijna.length) {
    root.append(kop('Bijna compleet'), el('div', { class: 'rows' }, bijna.map((p) =>
      el('a', { class: 'row', href: `#/land/${p.iss.code}` },
        flag(p.iss.code, 32),
        el('div', {},
          el('div', { class: 'row-name', text: p.iss.name }),
          el('div', { class: 'row-sub', text: `nog ${plural(p.total - p.have, 'munt', 'munten')} te gaan` })),
        el('span', { class: 'row-count' }, el('b', { text: p.have }), ` / ${p.total}`)))));
  }

  // -- zeldzaamste munten, gemeten naar oplage
  const zeldzaam = mijn.filter((c) => c.mintage).sort((a, b) => a.mintage - b.mintage).slice(0, 10);
  if (zeldzaam.length >= 3) {
    root.append(kop('Je munten met de kleinste oplage'),
      strip(zeldzaam, (c) => c.mintage.toLocaleString('nl-NL')));
  }

  // -- per jaar
  root.append(kop('Herdenkingsmunten per jaar'), el('div', { class: 'year-rows' },
    cat.progressByYear(owned).map(([year, p]) => el('a', {
      class: 'year-row', href: '#/zoek', onclick: () => zoekOp({ years: [year] }),
      'aria-label': `${year}: ${p.have} van ${p.total} munten`,
    }, el('span', { text: year }), bar(p.have, p.total), el('b', { text: `${p.have}/${p.total}` })))));
}
