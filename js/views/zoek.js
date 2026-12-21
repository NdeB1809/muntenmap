// Het scherm voor onderweg: in twee tikken zien of je een munt al hebt.
// Het jaartal staat op de munt, en het land lees je er meestal ook af - dus vlag plus
// jaar is genoeg. De filters blijven bewaard zolang de app open staat.
//
// Heb je een land gekozen, dan klapt de vlaggenlijst in: de munten zelf horen in beeld te
// staan en niet onder vijfentwintig knopjes.
//
// Daarbij een hulpje voor het enige geval waarin dat niet lukt: je ziet wel een
// opschrift staan, maar weet niet welk land dat is. SLOVENSKO, LËTZEBUERG of
// ΕΛΛΗΝΙΚΗ ΔΗΜΟΚΡΑΤΙΑ zeggen je niets, en Grieks of cyrillisch kun je niet intypen.

import * as cat from '../catalog.js';
import { ownedMap } from '../db.js';
import { COUNTRY_MARKS, SCRIPTS } from '../spec.js';
import { ICON, coinGrid, el, flag, kop, leeg, plural, segment } from '../ui.js';

const KEY = 'zoekstate';
const MAX = 120;                 // zoveel munten tegelijk tekenen
const MODI = [['alles', 'Alles'], ['mis', 'Nog niet'], ['heb', 'In bezit']];

function loadState() {
  let s = {};
  try { s = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { /* begin leeg */ }
  return {
    countries: new Set(s.countries || []), years: new Set(s.years || []), text: s.text || '', mode: s.mode || 'alles',
  };
}

const saveState = (s) => sessionStorage.setItem(KEY, JSON.stringify({
  ...s, countries: [...s.countries], years: [...s.years],
}));

/** Zet een zoekopdracht klaar vanuit een ander scherm. */
export const zoekOp = ({ countries = [], years = [], text = '' }) =>
  saveState({ countries, years, text, mode: 'alles' });

export async function view(root, setHead) {
  const owned = await ownedMap();
  const state = loadState();
  setHead('Zoeken', 'Heb ik deze munt al?');

  let landenOpen = false;        // toch nog een land erbij kiezen
  let merkenOpen = false;
  let max = MAX;

  // -- tekstveld
  const input = el('input', {
    class: 'field', type: 'search', value: state.text, enterkeyhint: 'search', autocomplete: 'off',
    placeholder: 'Thema, land, jaartal of opschrift', 'aria-label': 'Zoek in de catalogus',
    oninput: () => { state.text = input.value; max = MAX; teken(); },
    onkeydown: (e) => { if (e.key === 'Enter') input.blur(); },   // toetsenbord weg, resultaten in beeld
  });

  // -- landen
  const gekozen = el('div', { class: 'chip-row' });
  const landen = el('div', { class: 'flag-grid' }, cat.issuers().map((iss) => el('button', {
    type: 'button', title: iss.name, 'aria-label': iss.name, dataset: { code: iss.code },
    onclick: () => {
      state.countries.has(iss.code) ? state.countries.delete(iss.code) : state.countries.add(iss.code);
      landenOpen = false;
      max = MAX;
      teken();
    },
  }, flag(iss.code, 30), iss.code)));

  // -- jaartallen
  const jaren = el('div', { class: 'chip-scroll' }, [...cat.catalog().years].reverse().map((y) => el('button', {
    class: 'chip', type: 'button', text: y, dataset: { year: y },
    onclick: () => {
      state.years.has(y) ? state.years.delete(y) : state.years.add(y);
      max = MAX;
      teken();
    },
  })));

  // -- 'welk land is dit?'
  const merken = el('div', { class: 'marks' });
  for (const [script, titel, uitleg] of SCRIPTS) {
    merken.append(kop(titel), el('p', { class: 'hint', text: uitleg }));
    for (const m of COUNTRY_MARKS.filter((x) => x.script === script)
      .sort((a, b) => a.marks[0].localeCompare(b.marks[0], 'nl'))) {
      merken.append(el('button', {
        class: 'mark', type: 'button',
        onclick: () => {
          // Schone start: een oud jaartal uit een vorige zoekopdracht zou hier
          // stilletjes bijna alles wegfilteren.
          state.countries = new Set([m.code]);
          state.years.clear();
          state.text = '';
          state.mode = 'alles';
          input.value = '';
          merkenOpen = false;
          max = MAX;
          teken();
          window.scrollTo(0, 0);
        },
      },
      el('span', { class: 'mark-text' },
        el('b', { text: m.marks.join('  of  ') }),
        (m.kort || m.extra) && el('i', { text: m.kort ? `ook als ${m.kort}` : `of ${m.extra}` })),
      flag(m.code, 26),
      el('span', { class: 'mark-land', text: cat.issuer(m.code).name })));
    }
  }
  const merkKnop = el('button', {
    class: 'btn btn-wide btn-mark', type: 'button',
    onclick: () => { merkenOpen = !merkenOpen; teken(); },
  });

  // -- resultaten
  const keuze = el('div', {});
  const samenvatting = el('p', { class: 'result-count', role: 'status' });
  const wis = el('button', {
    class: 'link', type: 'button', text: 'Alles wissen',
    onclick: () => {
      Object.assign(state, { countries: new Set(), years: new Set(), text: '', mode: 'alles' });
      input.value = '';
      landenOpen = false;
      teken();
      window.scrollTo(0, 0);
    },
  });
  const balk = el('div', { class: 'result-bar' }, samenvatting, wis);
  const results = el('div', {});

  function teken() {
    saveState(state);
    const { treffers, beschrijving } = cat.search(state);
    const actief = !!(state.countries.size || state.years.size || state.text.trim());

    // -- filters
    gekozen.replaceChildren(
      ...cat.issuers().filter((i) => state.countries.has(i.code)).map((iss) => el('button', {
        class: 'chip on', type: 'button', 'aria-label': `${iss.name} weghalen`,
        onclick: () => { state.countries.delete(iss.code); teken(); },
      }, flag(iss.code, 20), iss.name, el('span', { class: 'x', html: ICON.kruis }))),
      el('button', {
        class: 'chip', type: 'button', text: landenOpen ? 'Sluiten' : 'Land erbij',
        onclick: () => { landenOpen = !landenOpen; teken(); },
      }));
    gekozen.hidden = !state.countries.size;
    landen.hidden = !!state.countries.size && !landenOpen;
    for (const b of landen.children) b.setAttribute('aria-pressed', String(state.countries.has(b.dataset.code)));

    // Jaren zonder munten voor deze landen vervagen: dan weet je dat vóór je tikt.
    const bereik = cat.coins().filter((c) => !state.countries.size || state.countries.has(c.issuer));
    for (const b of jaren.children) {
      const y = Number(b.dataset.year);
      b.setAttribute('aria-pressed', String(state.years.has(y)));
      b.classList.toggle('vaag', !bereik.some((c) => c.type === 'commemorative' && c.year === y));
    }

    merken.hidden = !merkenOpen;
    merkKnop.textContent = merkenOpen ? 'Opschriften verbergen' : 'Welk land is dit? Zoek op het opschrift';
    merkKnop.hidden = actief && !merkenOpen;

    // -- resultaten
    balk.hidden = !actief || merkenOpen;
    results.hidden = merkenOpen;
    keuze.hidden = balk.hidden;
    if (!actief) {
      results.replaceChildren(leeg('Sta je bij een munt? Tik de vlag aan en daarna het jaartal dat op de munt staat.'));
      return;
    }

    const alle = [...treffers, ...beschrijving];
    const heb = alle.filter((c) => owned.has(c.id)).length;
    samenvatting.textContent = `${plural(alle.length, 'munt', 'munten')}, ${heb} in bezit`;
    keuze.replaceChildren(segment(
      [['alles', `Alles ${alle.length}`], ['mis', `Nog niet ${alle.length - heb}`], ['heb', `In bezit ${heb}`]],
      state.mode, (key) => { state.mode = key; max = MAX; teken(); }));
    keuze.hidden = !alle.length;

    const past = (c) => state.mode === 'alles' || (state.mode === 'heb') === owned.has(c.id);
    const boven = treffers.filter(past);
    const onder = beschrijving.filter(past);
    results.replaceChildren();
    if (!alle.length) {
      results.append(leeg('Niets gevonden. Probeer een ander jaartal of minder filters.'));
      return;
    }
    if (!boven.length && !onder.length) {
      results.append(leeg(state.mode === 'heb' ? 'Hiervan heb je nog niets.' : 'Deze heb je allemaal al!'));
      return;
    }
    const opts = {
      showFlag: true,
      style: 'bright',             // bij zoeken tellen alle munten even zwaar
      onToggle: (id, heeft) => { heeft ? owned.set(id, {}) : owned.delete(id); teken(); },
    };
    if (boven.length) results.append(coinGrid(boven.slice(0, max), owned, opts));
    const ruimte = max - boven.length;
    if (onder.length && ruimte > 0) {
      results.append(kop(boven.length ? 'Ook genoemd in de beschrijving' : 'Genoemd in de beschrijving'),
        coinGrid(onder.slice(0, ruimte), owned, opts));
    }
    const rest = boven.length + onder.length - max;
    if (rest > 0) {
      results.append(el('button', {
        class: 'btn btn-wide', type: 'button', style: 'margin-top:18px', text: `Nog ${rest} munten tonen`,
        onclick: () => { max += 240; teken(); },
      }));
    }
  }

  teken();
  root.append(input, el('div', { class: 'filters' }, gekozen, landen, jaren), merkKnop, merken, balk, keuze, results);
}
