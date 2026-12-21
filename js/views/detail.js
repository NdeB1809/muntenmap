// Muntdetail: grote munt die je kunt omdraaien, afvinken, je eigen exemplaar en de gegevens.

import * as cat from '../catalog.js';
import * as db from '../db.js';
import { pick, shrink } from '../photo.js';
import { PHYSICAL, commonSides, mintageContext } from '../spec.js';
import { ICON, buren, el, flag, formatMintage, kop, leeg, toast, uitklap, wissel } from '../ui.js';

const alineas = (tekst) => (tekst || '').split(/\n{2,}/).filter(Boolean).map((p) => el('p', { text: p }));

const tabel = (rijen) => el('dl', { class: 'specs' }, rijen
  .filter(([, v]) => v)
  .map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', {}, v))));

/** De munt zelf: tikken draait hem om, vegen gaat naar de vorige of volgende. */
function munt(coin, sides, blader) {
  const keer = sides[sides.length - 1];
  const zijde = (src, alt, extra) => el('div', { class: 'hero-side ' + extra, style: `background-image:url("img/thumb/${src}.webp")` },
    el('img', { src: `img/full/${src}.webp`, alt }));

  const coinEl = el('button', { class: 'hero-coin', type: 'button', 'aria-label': 'Munt omdraaien' },
    el('span', { class: 'hero-flip' },
      coin.imageUrl
        ? zijde(coin.image, `De munt ${coin.title} van ${coin.issuerName}`, 'voor')
        : el('div', { class: 'hero-side voor' }, el('div', { class: 'coin-none', text: 'De ECB heeft van deze munt nog geen afbeelding vrijgegeven.' })),
      zijde(keer.id, 'De gemeenschappelijke zijde', 'achter')));

  const bijschrift = el('p', { class: 'hero-hint' });
  const teken = () => {
    const om = coinEl.classList.contains('om');
    bijschrift.innerHTML = ICON.draai;
    bijschrift.append(om ? 'Gemeenschappelijke zijde' : 'Tik op de munt om hem om te draaien');
  };
  teken();

  let start = null;
  let geveegd = false;
  coinEl.addEventListener('touchstart', (e) => {
    geveegd = false;
    start = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null;
  }, { passive: true });
  coinEl.addEventListener('touchend', (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start[0];
    const dy = e.changedTouches[0].clientY - start[1];
    start = null;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    geveegd = true;                              // geen omdraaien aan het eind van een veeg
    blader(dx < 0 ? 'volgende' : 'vorige');
  });
  coinEl.addEventListener('click', () => {
    if (geveegd) { geveegd = false; return; }
    coinEl.classList.toggle('om');
    teken();
  });
  return { coinEl, bijschrift };
}

export async function view(root, setHead, id) {
  const coin = cat.byId(id);
  if (!coin) {
    setHead('Niet gevonden');
    root.append(leeg('Deze munt staat niet in de catalogus.'));
    return undefined;
  }

  const rows = await db.ownedMap();
  let row = rows.get(coin.id) || null;
  const buur = buren(coin.id);
  setHead(coin.issuerName, buur.plek ? `${buur.plek} van ${buur.totaal}` : coin.yearLabel);

  // -- afbeelding en bladeren
  const blader = (kant) => {
    if (buur[kant]) document.dispatchEvent(new CustomEvent('vervang-route', { detail: `#/munt/${buur[kant]}` }));
  };
  const sides = commonSides(coin);
  const { coinEl, bijschrift } = munt(coin, sides, blader);
  const pijl = (kant, icoon, label) => el('button', {
    class: 'hero-nav', type: 'button', html: icoon, 'aria-label': label,
    disabled: !buur[kant], style: buur.plek ? null : 'visibility:hidden', onclick: () => blader(kant),
  });
  const hero = el('div', { class: 'hero' },
    pijl('vorige', ICON.links, 'Vorige munt'), coinEl, pijl('volgende', ICON.rechts, 'Volgende munt'));

  // -- mijn exemplaar
  const ownBlock = el('div', {});
  let bewaarNotitie = async () => {};

  async function tekenEigen() {
    if (!row) { ownBlock.replaceChildren(); bewaarNotitie = async () => {}; return; }

    const url = await db.photoUrl(row.photoId);
    const foto = async (camera) => {
      try {
        const file = await pick({ camera });
        if (!file) return;
        row = await db.setPhoto(coin.id, await shrink(file));
        toast('Foto opgeslagen');
        klaar();
      } catch (err) {
        toast(err.message || 'De foto kon niet worden opgeslagen.');
      }
    };
    const klaar = () => {
      document.dispatchEvent(new CustomEvent('collection-changed'));
      return tekenEigen();
    };

    const note = el('textarea', {
      class: 'field', rows: 2,
      placeholder: 'Notitie, bijvoorbeeld: wisselgeld in Lissabon, mei 2026',
      'aria-label': 'Notitie bij deze munt',
    });
    note.value = row.note || '';
    let timer = null;
    bewaarNotitie = async () => {
      clearTimeout(timer);
      if (!row || note.value === (row.note || '')) return;
      row = (await db.setNote(coin.id, note.value)) || row;
      document.dispatchEvent(new CustomEvent('collection-changed'));
    };
    note.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(bewaarNotitie, 700); });
    note.addEventListener('blur', () => bewaarNotitie());

    const getal = el('b', { text: db.aantal(row), 'aria-live': 'polite' });
    const stapKnop = (icoon, label, d) => el('button', {
      type: 'button', html: icoon, 'aria-label': label,
      onclick: async () => {
        const n = db.aantal(row) + d;
        if (n < 1 || n > 999) return;
        row = (await db.setCount(coin.id, n)) || row;
        getal.textContent = db.aantal(row);
        minder.disabled = db.aantal(row) < 2;
        document.dispatchEvent(new CustomEvent('collection-changed'));
      },
    });
    const minder = stapKnop(ICON.min, 'Eén exemplaar minder', -1);
    minder.disabled = db.aantal(row) < 2;

    ownBlock.replaceChildren(el('div', { class: 'card own' },
      el('div', { class: 'own-count' },
        el('span', { text: 'Aantal exemplaren' }),
        el('div', { class: 'stepper' }, minder, getal, stapKnop(ICON.plus, 'Eén exemplaar meer', 1))),
      note,
      url && el('img', {
        class: 'own-photo', src: url, alt: 'Foto van mijn eigen munt',
        onload: () => URL.revokeObjectURL(url),
      }),
      el('div', { class: 'btn-pair' },
        el('button', { class: 'btn', type: 'button', text: url ? 'Nieuwe foto' : 'Foto maken', onclick: () => foto(true) }),
        el('button', { class: 'btn', type: 'button', text: 'Kies een foto', onclick: () => foto(false) }),
        url && el('button', {
          class: 'btn', type: 'button', text: 'Wis foto',
          onclick: async () => {
            if (!confirm('Je foto van deze munt verwijderen?')) return;
            row = await db.setPhoto(coin.id, null);
            toast('Foto verwijderd');
            klaar();
          },
        })),
      row.ownedAt && el('p', { class: 'own-date', text: 'In je map sinds '
        + new Date(row.ownedAt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) })));
  }

  // -- knop 'heb ik'
  const toggle = el('button', { class: 'toggle-have', type: 'button' });
  const teken = () => {
    toggle.innerHTML = (row ? ICON.check : ICON.plus) + `<span>${row ? 'In mijn verzameling' : 'Toevoegen aan verzameling'}</span>`;
    toggle.classList.toggle('on', !!row);
    coinEl.classList.toggle('have', !!row);
  };
  toggle.addEventListener('click', async () => {
    toggle.disabled = true;
    await bewaarNotitie();                       // zodat 'ongedaan maken' de laatste tekst terugzet
    await wissel(coin, !row);
    row = (await db.get('owned', coin.id)) || null;
    teken();
    await tekenEigen();
    toggle.disabled = false;
  });
  teken();
  await tekenEigen();

  // -- gezamenlijke uitgifte: hetzelfde ontwerp in andere landen
  const familie = cat.siblings(coin);
  const heb = familie.filter((c) => rows.has(c.id)).length;

  const zeldzaam = mintageContext(coin, cat.coins());

  root.append(
    hero, bijschrift,
    el('div', { class: 'detail-head' },
      el('h2', { text: coin.title }),
      el('p', {}, flag(coin.issuer, 20), `${coin.issuerName} · ${coin.yearLabel}`)),
    toggle, ownBlock,
    kop('Wat staat erop'),
    el('div', { class: 'prose' }, alineas(coin.description)),
    tabel([
      [coin.type === 'regular' ? 'In omloop' : 'Uitgegeven', coin.type === 'regular' ? coin.yearLabel : coin.issueDate || coin.yearLabel],
      ['Soort', coin.type === 'regular' ? 'Reguliere nationale zijde' : 'Herdenkingsmunt'],
      ['Oplage', formatMintage(coin)],
      ['Zeldzaamheid', zeldzaam && [el('span', { class: 'rarity', text: zeldzaam.oordeel }), el('small', { text: zeldzaam.zin })]],
      ['Randschrift', coin.edge],
    ]));

  if (familie.length) {
    root.append(kop('Zelfde ontwerp, ander land'),
      el('p', { class: 'hint', text: `${coin.jointName}: ${heb} van de ${familie.length} andere landen in bezit.` }),
      el('div', { class: 'chip-row' }, familie.map((c) => el('a', {
        class: 'chip' + (rows.has(c.id) ? ' on' : ''), href: `#/munt/${c.id}`,
        'aria-label': `${c.issuerName}, ${rows.has(c.id) ? 'in bezit' : 'nog niet in bezit'}`,
      }, flag(c.issuer, 20), c.issuer))));
  }

  root.append(
    uitklap('De gemeenschappelijke zijde',
      el('p', { text: 'De achterkant is bij alle euromunten hetzelfde; alleen de voorkant verschilt per land.' }),
      sides.map((z) => el('div', { class: 'side-row' },
        el('img', { src: `img/thumb/${z.id}.webp`, alt: '', width: 84, height: 84, loading: 'lazy' }),
        el('div', {}, el('h4', { text: z.naam }), el('p', { text: z.tekst })))),
      sides.length > 1 && el('p', { text: 'Deze munt is in beide ontwerpen geslagen; welke jij hebt, hangt af van het jaartal op je exemplaar.' })),
    uitklap('Fysieke kenmerken', tabel(PHYSICAL)),
    coin.descriptionEn
      ? uitklap('Originele ECB-tekst (Engels)', el('p', { class: 'muted', text: coin.titleEn }), alineas(coin.descriptionEn))
      : '',                                      // append() zou 'undefined' als tekst neerzetten
    el('p', { class: 'source' }, 'Tekst en afbeelding: Europese Centrale Bank. ',
      el('a', { href: coin.sourceUrl, target: '_blank', rel: 'noopener', text: 'Bekijk op ecb.europa.eu' })));

  return () => bewaarNotitie();
}
