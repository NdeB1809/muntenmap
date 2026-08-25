// Muntdetail: grote afbeelding, alle specificaties, afvinken, eigen foto en notitie.

import * as cat from '../catalog.js';
import * as db from '../db.js';
import { capture } from '../photo.js';
import { el, flagSrc, formatMintage, toast } from '../ui.js';

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

function spec(key, value) {
  if (!value) return null;
  return el('div', {}, el('div', { class: 'k', text: key }), el('div', { class: 'v', text: value }));
}

/** De onvertaalde ECB-tekst, uitklapbaar - handig om een vertaling na te lopen. */
function original(coin) {
  if (!coin.descriptionEn) return null;
  const body = el('div', { class: 'prose', hidden: true, style: 'margin-top:10px' },
    el('p', { text: coin.titleEn, style: 'color:var(--text-mute)' }),
    ...coin.descriptionEn.split(/\n{2,}/).filter(Boolean).map((p) => el('p', { text: p })));
  const btn = el('button', {
    class: 'btn btn-wide', type: 'button', style: 'margin-top:12px',
    text: 'Toon de originele ECB-tekst',
    onclick: () => {
      body.hidden = !body.hidden;
      btn.textContent = body.hidden ? 'Toon de originele ECB-tekst' : 'Verberg de originele ECB-tekst';
    },
  });
  return el('div', {}, btn, body);
}

export async function view(root, setHead, id) {
  const coin = cat.byId(id);
  if (!coin) {
    setHead('Niet gevonden');
    root.append(el('p', { class: 'empty', text: 'Deze munt staat niet in de catalogus.' }));
    return;
  }

  let row = await db.get('owned', coin.id);
  let have = !!row;
  setHead(coin.issuerName, `${coin.yearLabel} · 2 euro`);

  // -- afbeelding
  const hero = el('div', { class: 'detail-hero' + (have ? ' have' : '') });
  if (coin.imageUrl) {
    hero.append(el('img', { src: `img/full/${coin.image}.webp`, alt: `De ${coin.title}-munt van ${coin.issuerName}` }));
  } else {
    hero.append(el('div', { class: 'coin-none', text: 'De ECB heeft van deze munt nog geen afbeelding vrijgegeven.' }));
  }

  // -- knop 'heb ik'
  const toggle = el('button', { class: 'toggle-have' + (have ? ' on' : ''), type: 'button' });
  const paint = () => {
    toggle.innerHTML = (have ? CHECK : PLUS) + `<span>${have ? 'In mijn verzameling' : 'Toevoegen aan verzameling'}</span>`;
    toggle.classList.toggle('on', have);
    hero.classList.toggle('have', have);
  };
  toggle.addEventListener('click', async () => {
    have = !have;
    paint();
    await db.setOwned(coin.id, have);
    if (have) db.requestPersistence();
    row = await db.get('owned', coin.id);
    ownBlock.replaceChildren(...(await ownParts()));
    toast(have ? 'Toegevoegd aan je verzameling' : 'Uit je verzameling gehaald');
    document.dispatchEvent(new CustomEvent('collection-changed'));
  });
  paint();

  // -- eigen foto en notitie (alleen zinvol als je de munt hebt)
  const ownBlock = el('div', {});

  async function ownParts() {
    if (!have) return [];
    const parts = [el('p', { class: 'section-title', text: 'Mijn exemplaar' })];

    const url = await db.photoUrl(row && row.photoId);
    if (url) {
      parts.push(el('img', { class: 'own-photo', src: url, alt: 'Foto van mijn eigen munt' }));
    }

    parts.push(el('div', { class: 'btn-row', style: 'margin-top:10px' },
      el('button', {
        class: 'btn btn-wide', type: 'button',
        text: url ? 'Nieuwe foto maken' : 'Foto van mijn munt maken',
        onclick: async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          try {
            const blob = await capture();
            if (blob) {
              await db.setPhoto(coin.id, blob);
              row = await db.get('owned', coin.id);
              ownBlock.replaceChildren(...(await ownParts()));
              toast('Foto opgeslagen');
            }
          } catch (err) {
            toast(err.message || 'De foto kon niet worden opgeslagen.');
          } finally {
            btn.disabled = false;
          }
        },
      }),
      url && el('button', {
        class: 'btn btn-wide', type: 'button', text: 'Foto verwijderen',
        onclick: async () => {
          await db.setPhoto(coin.id, null);
          row = await db.get('owned', coin.id);
          ownBlock.replaceChildren(...(await ownParts()));
          toast('Foto verwijderd');
        },
      })));

    const note = el('textarea', {
      class: 'field', rows: 3, style: 'margin-top:10px;resize:vertical',
      placeholder: 'Waar en wanneer gevonden? Bijvoorbeeld: wisselgeld in Lissabon, mei 2026',
      'aria-label': 'Notitie bij deze munt',
    });
    note.value = (row && row.note) || '';
    let timer = null;
    note.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await db.setNote(coin.id, note.value);
        row = await db.get('owned', coin.id);
      }, 600);
    });
    note.addEventListener('blur', () => {
      clearTimeout(timer);
      db.setNote(coin.id, note.value);
    });
    parts.push(note);
    return parts;
  }
  ownBlock.replaceChildren(...(await ownParts()));

  // -- specificaties
  const specs = el('div', { class: 'specs' },
    spec('Land', coin.issuerName),
    spec(coin.type === 'regular' ? 'In omloop' : 'Jaar van uitgifte', coin.yearLabel),
    spec('Soort', coin.type === 'regular' ? 'Reguliere nationale zijde' : 'Herdenkingsmunt'),
    coin.jointName ? spec('Gezamenlijke uitgifte', coin.jointName) : null,
    spec('Oplage', formatMintage(coin)),
    spec('Uitgegeven', coin.issueDate),
    spec('Randschrift', coin.edge));

  root.append(
    hero,
    el('div', { class: 'detail-head' },
      el('h2', {}, el('img', { class: 'coin-flag', src: flagSrc(coin.issuer), alt: '', style: 'width:20px;height:13px;margin-right:7px' }), coin.title),
      el('p', { text: `${coin.issuerName} · ${coin.yearLabel}` })),
    toggle,
    ownBlock,
    el('p', { class: 'section-title', text: 'Wat staat erop' }),
    el('div', { class: 'prose' }, ...coin.description.split(/\n{2,}/).filter(Boolean).map((p) => el('p', { text: p }))),
    specs,
    el('p', { class: 'section-title', text: 'Bron' }),
    el('p', { class: 'prose' },
      'Beschrijving en afbeelding: Europese Centrale Bank. ',
      el('a', { href: coin.sourceUrl, target: '_blank', rel: 'noopener', text: 'Bekijk op ecb.europa.eu' })),
    original(coin),
  );
}
