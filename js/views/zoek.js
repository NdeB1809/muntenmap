// Het scherm voor onderweg: in twee tikken zien of je een munt al hebt.
// Land van de munt lees je van de munt af, het jaartal staat erop - dus vlag + jaar
// is meestal genoeg. De filters blijven bewaard zolang de app open staat.

import * as cat from '../catalog.js';
import { ownedIds } from '../db.js';
import { coinGrid, el, flagSrc, plural } from '../ui.js';

const KEY = 'zoekstate';

function loadState() {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY)) || {};
    return { countries: new Set(s.countries || []), years: new Set(s.years || []), text: s.text || '' };
  } catch {
    return { countries: new Set(), years: new Set(), text: '' };
  }
}

const saveState = (s) => sessionStorage.setItem(KEY, JSON.stringify({
  countries: [...s.countries], years: [...s.years], text: s.text,
}));

export async function view(root, setHead) {
  const owned = await ownedIds();
  const state = loadState();
  setHead('Zoeken', 'Heb ik deze munt al?');

  const results = el('div', {});
  const summary = el('p', { class: 'section-title' });

  const render = () => {
    saveState(state);
    const list = cat.filter(state);
    const have = list.filter((c) => owned.has(c.id)).length;
    const active = state.countries.size || state.years.size || state.text.trim();

    summary.textContent = !active
      ? 'Kies een vlag, een jaartal, of typ een zoekterm'
      : `${plural(list.length, 'munt', 'munten')} gevonden · ${have} in bezit`;

    results.replaceChildren();
    if (!active) {
      results.append(el('p', { class: 'empty', text: 'Sta je bij een munt? Tik de vlag aan en daarna het jaartal dat op de munt staat.' }));
    } else if (!list.length) {
      results.append(el('p', { class: 'empty', text: 'Niets gevonden. Probeer een ander jaartal of minder filters.' }));
    } else {
      results.append(coinGrid(list.slice(0, 240), owned, { showFlag: true }));
      if (list.length > 240) {
        results.append(el('p', { class: 'empty', text: `Nog ${list.length - 240} munten verborgen. Verfijn je zoekopdracht.` }));
      }
    }
  };

  // -- tekstveld
  const input = el('input', {
    class: 'field', type: 'search', value: state.text, enterkeyhint: 'search',
    placeholder: 'Zoek op thema, land of jaartal…', 'aria-label': 'Zoek in de catalogus',
    oninput: (e) => { state.text = e.target.value; render(); },
  });

  // -- vlaggen
  const flags = el('div', { class: 'chip-row' });
  for (const iss of cat.issuers()) {
    const chip = el('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(state.countries.has(iss.code)),
      title: iss.name,
      onclick: () => {
        state.countries.has(iss.code) ? state.countries.delete(iss.code) : state.countries.add(iss.code);
        chip.setAttribute('aria-pressed', String(state.countries.has(iss.code)));
        render();
      },
    }, el('img', { src: flagSrc(iss.code), alt: '' }), el('span', { text: iss.code }));
    flags.append(chip);
  }

  // -- jaartallen
  const years = el('div', { class: 'chip-scroll' });
  for (const y of [...cat.catalog().years].reverse()) {
    const chip = el('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(state.years.has(y)), text: String(y),
      onclick: () => {
        state.years.has(y) ? state.years.delete(y) : state.years.add(y);
        chip.setAttribute('aria-pressed', String(state.years.has(y)));
        render();
      },
    });
    years.append(chip);
  }

  const reset = el('button', {
    class: 'chip', type: 'button', text: 'Wissen',
    onclick: () => {
      state.countries.clear();
      state.years.clear();
      state.text = '';
      input.value = '';
      for (const c of [...flags.children, ...years.children]) c.setAttribute('aria-pressed', 'false');
      render();
    },
  });

  render();
  root.append(
    input,
    el('p', { class: 'section-title', text: 'Land' }), flags,
    el('p', { class: 'section-title', text: 'Jaar van uitgifte' }), years,
    el('div', { style: 'margin-top:12px' }, reset),
    summary, results,
  );
}
