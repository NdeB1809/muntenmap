// Albumoverzicht: alle landen, en per land het muntenraster.

import * as cat from '../catalog.js';
import { ownedIds } from '../db.js';
import { bar, coinGrid, el, flagSrc } from '../ui.js';

export async function countries(view, setHead) {
  const owned = await ownedIds();
  const progress = cat.progressByCountry(owned);
  const have = [...progress.values()].reduce((n, p) => n + p.have, 0);
  const total = cat.coins().length;

  setHead('Album', `${have} van ${total} munten`, `${Math.round((have / total) * 100)}%`);

  const list = el('div', { class: 'country-list' });
  for (const iss of cat.issuers()) {
    const p = progress.get(iss.code);
    list.append(el('a', { class: 'country', href: `#/land/${iss.code}` },
      el('img', { src: flagSrc(iss.code), alt: '', width: 32, height: 21 }),
      el('div', {},
        el('div', { class: 'country-name', text: iss.name }),
        el('div', { class: 'country-sub', text: `euro sinds ${iss.since}` })),
      el('div', { class: 'country-count', html: `<b>${p.have}</b> / ${p.total}` }),
      bar(p.have, p.total)));
  }

  view.append(el('p', { class: 'section-title', text: 'Kies een land' }), list);
}

const FILTERS = [
  ['alles', 'Alles'],
  ['mis', 'Nog niet'],
  ['heb', 'In bezit'],
];

export async function country(view, setHead, code) {
  const iss = cat.issuer(code);
  if (!iss) {
    setHead('Niet gevonden');
    view.append(el('p', { class: 'empty', text: 'Dit land bestaat niet in de catalogus.' }));
    return;
  }

  const owned = await ownedIds();
  const list = cat.coinsOf(code);
  const have = list.filter((c) => owned.has(c.id)).length;

  setHead(iss.name, `${have} van ${list.length} munten`, `${have}/${list.length}`);

  let mode = sessionStorage.getItem('albumFilter') || 'alles';
  const chips = el('div', { class: 'chip-row' });
  const body = el('div', {});

  const render = () => {
    body.replaceChildren();
    const shown = list.filter((c) => (mode === 'heb' ? owned.has(c.id) : mode === 'mis' ? !owned.has(c.id) : true));
    if (!shown.length) {
      body.append(el('p', { class: 'empty', text: mode === 'heb' ? 'Van dit land heb je nog geen munten.' : 'Je hebt alle munten van dit land. Compleet!' }));
      return;
    }
    const regular = shown.filter((c) => c.type === 'regular');
    const comm = shown.filter((c) => c.type === 'commemorative');
    if (regular.length) {
      body.append(el('p', { class: 'section-title', text: `Reguliere munten (${regular.length})` }), coinGrid(regular, owned));
    }
    if (comm.length) {
      body.append(el('p', { class: 'section-title', text: `Herdenkingsmunten (${comm.length})` }), coinGrid(comm, owned));
    }
  };

  for (const [key, label] of FILTERS) {
    const count = key === 'heb' ? have : key === 'mis' ? list.length - have : list.length;
    const chip = el('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(mode === key),
      text: `${label} (${count})`,
      onclick: () => {
        mode = key;
        sessionStorage.setItem('albumFilter', key);
        for (const c of chips.children) c.setAttribute('aria-pressed', String(c === chip));
        render();
      },
    });
    chips.append(chip);
  }

  render();
  view.append(chips, body);
}
