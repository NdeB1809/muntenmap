// Het scherm voor onderweg: in twee tikken zien of je een munt al hebt.
// Land van de munt lees je van de munt af, het jaartal staat erop - dus vlag + jaar
// is meestal genoeg. De filters blijven bewaard zolang de app open staat.
//
// Daarnaast een scanner die de tekst op een foto uitleest en daarmee de filters
// invult. Dat is een hulpmiddel, geen muntherkenning; zie js/ocr.js.

import * as cat from '../catalog.js';
import { ownedIds } from '../db.js';
import { pick } from '../photo.js';
import { coinGrid, el, flagSrc, plural, toast } from '../ui.js';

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
      scanReport.replaceChildren();
      syncChips();
      render();
    },
  });

  // -- scanner
  const scanReport = el('div', {});

  const scanButton = el('button', {
    class: 'btn btn-gold btn-wide', type: 'button',
    html: '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round">'
        + '<path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3"/><circle cx="12" cy="12" r="4"/></svg>'
        + '<span>Munt scannen</span>',
    onclick: async () => {
      const file = await pick();
      if (!file) return;

      scanButton.disabled = true;
      scanReport.replaceChildren(el('p', { class: 'empty', text: 'Foto voorbereiden…' }));
      const line = scanReport.firstElementChild;

      try {
        const ocr = await import('../ocr.js');
        const res = await ocr.read(file, (stap) => { line.textContent = stap + '…'; });
        scanReport.replaceChildren(...report(res, ocr.UNREADABLE));
      } catch (err) {
        scanReport.replaceChildren(el('div', { class: 'card' },
          el('p', { class: 'prose', style: 'margin:0', text: 'De scanner werkte niet: ' + err.message })));
      } finally {
        scanButton.disabled = false;
      }
    },
  });

  /** Bouwt het verslag van een scan en zet de gevonden filters. */
  function report(res, unreadable) {
    const parts = [];
    const countries = res.countries.map((c) => c.code);
    const found = countries.length || res.years.length;

    if (found) {
      state.countries.clear();
      state.years.clear();
      for (const code of countries) state.countries.add(code);
      for (const y of res.years) state.years.add(y);
      state.text = '';
      syncChips();
      render();

      const namen = countries.map((c) => cat.issuer(c).name);
      const stukjes = [];
      if (namen.length) stukjes.push(namen.join(' of '));
      if (res.years.length) stukjes.push(res.years.join(' of '));
      parts.push(el('div', { class: 'card' },
        el('p', { class: 'prose', style: 'margin:0',
          html: `Gelezen van de foto: <b>${stukjes.join(' · ')}</b>. De filters hieronder staan er nu op.` +
                (countries.some((c) => !res.countries.find((x) => x.code === c && x.exact))
                  ? '<br><span style="color:var(--warn)">Het opschrift was niet helemaal scherp te lezen, dus controleer het land even.</span>'
                  : '')})));
      toast('Filters ingevuld vanaf de foto');
    } else {
      parts.push(el('div', { class: 'card' },
        el('p', { class: 'prose', style: 'margin:0 0 10px',
          text: 'Op deze foto kon ik geen land of jaartal lezen.' }),
        el('p', { class: 'prose', style: 'margin:0',
          html: 'Wat helpt: <b>daglicht</b>, de camera <b>recht boven</b> de munt, de munt het <b>hele beeld</b> laten vullen, '
              + 'en spiegeling vermijden door niet vlak onder een lamp te fotograferen. '
              + `Munten uit ${Object.values(unreadable).join(' en ')} — Griekenland en Bulgarije — kan de scanner niet lezen; `
              + 'tik daar de vlag met de hand aan.' })));
    }

    parts.push(el('button', {
      class: 'btn btn-wide', type: 'button', style: 'margin-top:10px',
      text: 'Toon de gelezen tekst',
      onclick: (e) => {
        const pre = e.currentTarget.nextElementSibling;
        pre.hidden = !pre.hidden;
        e.currentTarget.textContent = pre.hidden ? 'Toon de gelezen tekst' : 'Verberg de gelezen tekst';
      },
    }));
    parts.push(el('p', { class: 'prose', hidden: true, style: 'margin-top:10px;font-family:ui-monospace,monospace;font-size:12.5px',
      text: (res.text || '(niets gelezen)') + `\n\n— ${(res.ms / 1000).toFixed(1)} seconden` }));
    return parts;
  }

  render();
  root.append(
    el('p', { class: 'section-title', text: 'Scannen (proef)' }),
    scanButton,
    el('p', { class: 'prose', style: 'margin:8px 0 0;font-size:13px',
      text: 'Leest het jaartal en de landnaam van de foto en vult daarmee de filters in. Dit is een proef: '
          + 'op sleetse munten of bij weinig licht lukt het vaak niet. Weet hij het niet, dan laat hij je '
          + 'filters met rust — hij gokt nooit. Eerste keer duurt langer, want dan wordt de tekstlezer '
          + 'gedownload (ongeveer 8 MB, daarna bewaard).' }),
    scanReport,
    el('p', { class: 'section-title', text: 'Of zelf filteren' }),
    input,
    el('p', { class: 'section-title', text: 'Land' }), flags,
    el('p', { class: 'section-title', text: 'Jaar van uitgifte' }), years,
    el('div', { style: 'margin-top:12px' }, reset),
    summary, results,
  );
}
