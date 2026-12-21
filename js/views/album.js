// Albumoverzicht: alle landen, en per land het muntenraster.

import * as cat from '../catalog.js';
import { ownedMap } from '../db.js';
import { COUNTRY_MARKS } from '../spec.js';
import { ICON, bar, coinGrid, el, flag, kop, leeg, plural, ring, segment, strip } from '../ui.js';
import { zoekOp } from './zoek.js';

export async function countries(root, setHead) {
  const owned = await ownedMap();
  const alle = cat.coins();
  const mijn = alle.filter((c) => owned.has(c.id));
  const progress = cat.progressByCountry(owned);
  const compleet = [...progress.values()].filter((p) => p.have === p.total).length;

  setHead('Muntenmap van Niels', '2-euromunten van alle eurolanden');

  root.append(el('a', { class: 'hero-card', href: '#/mijn' },
    ring(mijn.length, alle.length),
    el('div', {},
      el('p', { class: 'hero-kicker', text: 'Mijn verzameling' }),
      el('p', { class: 'hero-big' }, el('b', { text: mijn.length }), ` van ${alle.length}`),
      el('p', { class: 'hero-sub', text: !mijn.length
        ? 'Tik op een plusje bij een munt om te beginnen'
        : `nog ${alle.length - mijn.length} te gaan`
          + (compleet ? ` · ${plural(compleet, 'land', 'landen')} compleet` : '') }))));

  if (mijn.length) {
    const recent = [...mijn]
      .sort((a, b) => (owned.get(b.id).ownedAt || '').localeCompare(owned.get(a.id).ownedAt || ''))
      .slice(0, 12);
    root.append(kop('Laatst toegevoegd'), strip(recent, (c) => (c.type === 'regular' ? 'regulier' : c.year)));
  }

  // De nieuwste jaargang is waar je onderweg het meest naar uitkijkt.
  const jaren = cat.progressByYear(owned);
  const [jaar, stand] = jaren[0];
  root.append(kop('Nieuwste uitgiften'), el('a', { class: 'row', href: '#/zoek', onclick: () => zoekOp({ years: [jaar] }) },
    el('span', { class: 'row-year', text: jaar }),
    el('div', {},
      el('div', { class: 'row-name', text: plural(stand.total, 'herdenkingsmunt', 'herdenkingsmunten') }),
      el('div', { class: 'row-sub', text: stand.have ? `${stand.have} in bezit` : 'nog geen in bezit' })),
    el('span', { class: 'row-go', html: ICON.rechts })));

  root.append(kop('Landen'), el('div', { class: 'country-list' }, cat.issuers().map((iss) => {
    const p = progress.get(iss.code);
    const klaar = p.have === p.total;
    return el('a', {
      class: 'country' + (klaar ? ' done' : ''), href: `#/land/${iss.code}`,
      'aria-label': `${iss.name}, ${p.have} van ${p.total} munten`,
    },
    flag(iss.code, 30),
    el('span', { class: 'country-count' }, klaar
      ? el('span', { class: 'country-done', html: ICON.check })
      : [el('b', { text: p.have }), `/${p.total}`]),
    el('span', { class: 'country-name', text: iss.name }),
    bar(p.have, p.total));
  })));
}

const MODI = [['alles', 'Alles'], ['mis', 'Nog niet'], ['heb', 'In bezit']];

export async function country(root, setHead, arg) {
  const code = (arg || '').toUpperCase();
  const iss = cat.issuer(code);
  if (!iss) {
    setHead('Niet gevonden');
    root.append(leeg('Dit land bestaat niet in de catalogus.'));
    return;
  }

  const owned = await ownedMap();
  const list = cat.coinsOf(code);
  let mode = sessionStorage.getItem('albumFilter') || 'alles';
  const body = el('div', {});

  const keuze = segment(MODI, mode, (key) => {
    mode = key;
    sessionStorage.setItem('albumFilter', key);
    teken();
  });

  const tel = () => {
    const nu = list.filter((c) => owned.has(c.id)).length;
    const aantallen = { alles: list.length, mis: list.length - nu, heb: nu };
    setHead(iss.name, `${nu} van ${list.length} munten`, nu / list.length);
    for (const [key, label] of MODI) keuze.label(key, `${label} ${aantallen[key]}`);
  };

  const opts = {
    style: 'album',
    onToggle: (id, heeft) => {
      heeft ? owned.set(id, {}) : owned.delete(id);
      tel();
      if (mode !== 'alles') teken();             // de munt hoort nu in een ander filter
    },
  };

  function teken() {
    body.replaceChildren();
    const shown = list.filter((c) => mode === 'alles' || (mode === 'heb') === owned.has(c.id));
    if (!shown.length) {
      body.append(leeg(mode === 'heb' ? 'Van dit land heb je nog geen munten.' : 'Je hebt alle munten van dit land. Compleet!'));
      return;
    }
    for (const [type, titel] of [['regular', 'Reguliere munten'], ['commemorative', 'Herdenkingsmunten']]) {
      const groep = shown.filter((c) => c.type === type);
      if (groep.length) body.append(kop(titel), coinGrid(groep, owned, opts));
    }
  }

  const merk = COUNTRY_MARKS.find((m) => m.code === code);
  tel();
  teken();
  root.append(
    el('div', { class: 'land-head' }, flag(code, 42),
      el('p', {}, `Euro sinds ${iss.since}`, merk && el('br', {}),
        merk && ['Op de munt: ', el('b', { text: merk.marks.join(' of ') }), merk.kort && ` of ${merk.kort}`])),
    keuze, body);
}
