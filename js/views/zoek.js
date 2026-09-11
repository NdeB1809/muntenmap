// Het scherm voor onderweg: in twee tikken zien of je een munt al hebt.
// Het jaartal staat op de munt, en het land lees je er meestal ook af - dus vlag plus
// jaar is genoeg. De filters blijven bewaard zolang de app open staat.
//
// Daarbij een hulpje voor het enige geval waarin dat niet lukt: je ziet wel een
// opschrift staan, maar weet niet welk land dat is. SLOVENSKO, LËTZEBUERG of
// ΕΛΛΗΝΙΚΗ ΔΗΜΟΚΡΑΤΙΑ zeggen je niets, en Grieks of cyrillisch kun je niet intypen.

import * as cat from '../catalog.js';
import { ownedIds } from '../db.js';
import { COUNTRY_MARKS, SCRIPTS } from '../spec.js';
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
      results.append(coinGrid(list.slice(0, 240), owned, {
        showFlag: true,
        style: 'bright',           // bij zoeken tellen alle munten even zwaar
        onToggle: (id, heeft) => { heeft ? owned.add(id) : owned.delete(id); render(); },
      }));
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
  const flagChips = new Map();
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
    flagChips.set(iss.code, chip);
    flags.append(chip);
  }

  // -- jaartallen
  const years = el('div', { class: 'chip-scroll' });
  const yearChips = new Map();
  for (const y of [...cat.catalog().years].reverse()) {
    const chip = el('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(state.years.has(y)), text: String(y),
      onclick: () => {
        state.years.has(y) ? state.years.delete(y) : state.years.add(y);
        chip.setAttribute('aria-pressed', String(state.years.has(y)));
        render();
      },
    });
    yearChips.set(y, chip);
    years.append(chip);
  }

  const syncChips = () => {
    for (const [code, chip] of flagChips) chip.setAttribute('aria-pressed', String(state.countries.has(code)));
    for (const [y, chip] of yearChips) chip.setAttribute('aria-pressed', String(state.years.has(y)));
    input.value = state.text;
  };

  const reset = el('button', {
    class: 'chip', type: 'button', text: 'Wissen',
    onclick: () => {
      state.countries.clear();
      state.years.clear();
      state.text = '';
      syncChips();
      render();
    },
  });

  // -- 'welk land is dit?'
  const marks = el('div', { class: 'marks', hidden: true });
  const byName = new Map(cat.issuers().map((i) => [i.code, i.name]));

  for (const [script, kop, uitleg] of SCRIPTS) {
    const rijen = COUNTRY_MARKS
      .filter((m) => m.script === script)
      .sort((a, b) => a.marks[0].localeCompare(b.marks[0], 'nl'));
    if (!rijen.length) continue;

    marks.append(el('p', { class: 'section-title', style: 'margin-top:16px', text: kop }));
    marks.append(el('p', { class: 'prose', style: 'margin:-4px 0 8px;font-size:12.5px', text: uitleg }));

    for (const m of rijen) {
      marks.append(el('button', {
        class: 'mark', type: 'button',
        onclick: () => {
          // Schone start: een oud jaartal uit een vorige zoekopdracht zou hier
          // bijna alles wegfilteren, en die knopjes staan op een telefoon onder
          // de vouw - dan zie je niet waarom je niets vindt.
          state.countries.clear();
          state.years.clear();
          state.countries.add(m.code);
          state.text = '';
          syncChips();
          render();
          marks.hidden = true;
          toggleMarks.textContent = 'Welk land is dit?';
          summary.scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
      },
      el('span', { class: 'mark-text' },
        el('b', { text: m.marks.join('  of  ') }),
        m.kort ? el('i', { text: `ook als ${m.kort}` }) : null,
        m.extra ? el('i', { text: `of ${m.extra}` }) : null),
      el('img', { src: flagSrc(m.code), alt: '', width: 26, height: 17 }),
      el('span', { class: 'mark-land', text: byName.get(m.code) })));
    }
  }

  const toggleMarks = el('button', {
    class: 'btn btn-gold btn-wide', type: 'button', text: 'Welk land is dit?',
    onclick: () => {
      marks.hidden = !marks.hidden;
      toggleMarks.textContent = marks.hidden ? 'Welk land is dit?' : 'Verbergen';
    },
  });

  render();
  root.append(
    toggleMarks,
    el('p', { class: 'prose', style: 'margin:8px 0 0;font-size:13px',
      text: 'Zie je een opschrift dat je niet thuis kunt brengen? Hier staat per land wat er op de munt staat, '
          + 'ook in Grieks en cyrillisch. Tik het aan en het land is ingevuld.' }),
    marks,
    el('p', { class: 'section-title', text: 'Zoeken' }),
    input,
    el('p', { class: 'section-title', text: 'Land' }), flags,
    el('p', { class: 'section-title', text: 'Jaar van uitgifte' }), years,
    el('div', { style: 'margin-top:12px' }, reset),
    summary, results,
  );
}
