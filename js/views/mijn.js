// Mijn verzameling: alles wat je hebt, bij elkaar.
// Het album laat zien wat je mist; dit scherm laat zien wat je hebt.

import * as cat from '../catalog.js';
import { aantal, ownedMap } from '../db.js';
import { bar, coinGrid, el, flag, leeg, plural, segment } from '../ui.js';

export async function view(root, setHead) {
  const owned = await ownedMap();
  const alle = cat.coins();
  let mijn = alle.filter((c) => owned.has(c.id));
  const dubbel = () => mijn.filter((c) => aantal(owned.get(c.id)) > 1);

  const hoofd = () => setHead('Mijn verzameling', `${mijn.length} van ${alle.length} munten`, mijn.length / alle.length);
  hoofd();

  const isLeeg = () => [
    leeg('Je verzameling is nog leeg. Tik op het plusje bij een munt in het album of bij het zoeken om hem hierin te zetten.'),
    el('a', { class: 'btn btn-gold btn-wide', href: '#/album', text: 'Naar het album' }),
  ];
  if (!mijn.length) {
    root.append(...isLeeg());
    return;
  }

  const sorts = [['land', 'Land'], ['jaar', 'Jaar'], ['nieuw', 'Nieuwste']];
  if (dubbel().length) sorts.push(['dubbel', 'Dubbel']);
  let sort = sessionStorage.getItem('mijnSort') || 'land';
  if (!sorts.some(([k]) => k === sort)) sort = 'land';
  const body = el('div', {});

  /** Een munt die je hier weghaalt hoort meteen uit het overzicht te verdwijnen. */
  const onToggle = (id, heeft) => {
    if (heeft) return;
    owned.delete(id);
    mijn = mijn.filter((c) => c.id !== id);
    hoofd();
    if (mijn.length) teken(); else root.replaceChildren(...isLeeg());
  };

  const groep = (titel, van, totaal, opts) => [
    el('div', { class: 'mine-head' }, titel,
      el('span', { class: 'mine-count' }, el('b', { text: van.length }), ` / ${totaal}`), bar(van.length, totaal)),
    coinGrid(van, owned, { style: 'bright', onToggle, ...opts }),
  ];

  function teken() {
    body.replaceChildren();
    if (sort === 'land') {
      for (const iss of cat.issuers()) {
        const van = mijn.filter((c) => c.issuer === iss.code);
        if (van.length) {
          body.append(...groep(el('a', { class: 'mine-name', href: `#/land/${iss.code}` }, flag(iss.code, 26), iss.name),
            van, cat.coinsOf(iss.code).length));
        }
      }
    } else if (sort === 'jaar') {
      const naam = (t) => el('span', { class: 'mine-name', text: t });
      for (const y of [...cat.catalog().years].reverse()) {
        const van = mijn.filter((c) => c.type === 'commemorative' && c.year === y);
        if (van.length) {
          body.append(...groep(naam(y), van,
            alle.filter((c) => c.type === 'commemorative' && c.year === y).length, { showFlag: true }));
        }
      }
      const regulier = mijn.filter((c) => c.type === 'regular');
      if (regulier.length) {
        body.append(...groep(naam('Reguliere munten'), regulier,
          alle.filter((c) => c.type === 'regular').length, { showFlag: true }));
      }
    } else if (sort === 'dubbel') {
      const lijst = dubbel();
      const extra = lijst.reduce((n, c) => n + aantal(owned.get(c.id)) - 1, 0);
      body.append(lijst.length
        ? el('p', { class: 'hint', text: `${plural(extra, 'exemplaar', 'exemplaren')} over om te ruilen.` })
        : leeg('Je hebt geen dubbele munten meer.'),
      coinGrid(lijst, owned, { showFlag: true, style: 'bright', onToggle }));
    } else {
      const lijst = [...mijn].sort((a, b) =>
        (owned.get(b.id).ownedAt || '').localeCompare(owned.get(a.id).ownedAt || ''));
      body.append(coinGrid(lijst, owned, { showFlag: true, style: 'bright', onToggle }));
    }
  }

  teken();
  root.append(segment(sorts, sort, (key) => {
    sort = key;
    sessionStorage.setItem('mijnSort', key);
    teken();
  }), body);
}
