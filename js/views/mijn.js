// Mijn verzameling: alles wat je hebt, bij elkaar, gegroepeerd per land.
// Het album laat zien wat je mist; dit scherm laat zien wat je hebt.

import * as cat from '../catalog.js';
import { ownedMap } from '../db.js';
import { bar, coinGrid, el, flagSrc, plural } from '../ui.js';

const SORTS = [
  ['land', 'Op land'],
  ['nieuw', 'Laatst toegevoegd'],
  ['jaar', 'Op jaartal'],
];

export async function view(root, setHead) {
  const rows = await ownedMap();
  const alle = cat.coins();
  const mijn = alle.filter((c) => rows.has(c.id));

  setHead('Mijn verzameling', `${mijn.length} van ${alle.length} munten`,
    `${Math.round((mijn.length / alle.length) * 100)}%`);

  if (!mijn.length) {
    root.append(el('p', { class: 'empty',
      text: 'Je verzameling is nog leeg. Tik op het plusje bij een munt in het album of bij het zoeken om hem hierin te zetten.' }));
    root.append(el('a', { class: 'btn btn-gold btn-wide', href: '#/album', text: 'Naar het album' }));
    return;
  }

  let sort = sessionStorage.getItem('mijnSort') || 'land';
  const body = el('div', {});
  const owned = new Set(mijn.map((c) => c.id));

  const render = () => {
    body.replaceChildren();

    if (sort === 'land') {
      for (const iss of cat.issuers()) {
        const van = mijn.filter((c) => c.issuer === iss.code);
        if (!van.length) continue;
        const totaal = alle.filter((c) => c.issuer === iss.code).length;
        body.append(el('div', { class: 'mine-head' },
          el('img', { src: flagSrc(iss.code), alt: '', width: 26, height: 17 }),
          el('span', { class: 'mine-name', text: iss.name }),
          el('span', { class: 'mine-count', html: `<b>${van.length}</b> / ${totaal}` }),
          bar(van.length, totaal)));
        body.append(coinGrid(van, owned, { style: 'bright', onToggle: verwijderd }));
      }
      return;
    }

    const lijst = [...mijn];
    if (sort === 'nieuw') {
      lijst.sort((a, b) => (rows.get(b.id).ownedAt || '').localeCompare(rows.get(a.id).ownedAt || ''));
    } else {
      lijst.sort((a, b) => (b.year || 0) - (a.year || 0) || a.issuerName.localeCompare(b.issuerName));
    }
    body.append(coinGrid(lijst, owned, { showFlag: true, style: 'bright', onToggle: verwijderd }));
  };

  /** Een munt die je hier weghaalt hoort meteen uit het overzicht te verdwijnen. */
  function verwijderd(id, heeft) {
    if (heeft) return;
    owned.delete(id);
    const i = mijn.findIndex((c) => c.id === id);
    if (i >= 0) mijn.splice(i, 1);
    setHead('Mijn verzameling', `${mijn.length} van ${alle.length} munten`,
      `${Math.round((mijn.length / alle.length) * 100)}%`);
    render();
  }

  const chips = el('div', { class: 'chip-row' });
  for (const [key, label] of SORTS) {
    const chip = el('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(sort === key), text: label,
      onclick: () => {
        sort = key;
        sessionStorage.setItem('mijnSort', key);
        for (const c of chips.children) c.setAttribute('aria-pressed', String(c === chip));
        render();
      },
    });
    chips.append(chip);
  }

  // Wat is er nog te halen bij de landen waar je al aan begonnen bent?
  const bezig = cat.issuers()
    .map((iss) => {
      const totaal = alle.filter((c) => c.issuer === iss.code).length;
      const heb = mijn.filter((c) => c.issuer === iss.code).length;
      return { iss, totaal, heb, mist: totaal - heb };
    })
    .filter((x) => x.heb && x.mist)
    .sort((a, b) => a.mist - b.mist)
    .slice(0, 3);

  render();
  root.append(chips, body);

  if (bezig.length) {
    root.append(el('p', { class: 'section-title', text: 'Bijna compleet' }));
    const lijst = el('div', { class: 'country-list' });
    for (const x of bezig) {
      lijst.append(el('a', { class: 'country', href: `#/land/${x.iss.code}` },
        el('img', { src: flagSrc(x.iss.code), alt: '', width: 32, height: 21 }),
        el('div', {},
          el('div', { class: 'country-name', text: x.iss.name }),
          el('div', { class: 'country-sub', text: `nog ${plural(x.mist, 'munt', 'munten')} te gaan` })),
        el('div', { class: 'country-count', html: `<b>${x.heb}</b> / ${x.totaal}` }),
        bar(x.heb, x.totaal)));
    }
    root.append(lijst);
  }
}
