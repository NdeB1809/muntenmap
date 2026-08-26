// Back-up, opslagstatus en verantwoording.

import * as cat from '../catalog.js';
import * as db from '../db.js';
import { el, toast } from '../ui.js';

const fmtBytes = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} kB`);
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' }) : 'nog nooit');

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Bewaart de back-up. Op een telefoon gaat dat via het deelmenu, zodat je hem in
 * een tik in OneDrive of Google Drive kunt zetten; downloaden zou het bestand daar
 * in je Downloads-map laten staan waar je het zelf nog moet verplaatsen.
 * Op een computer valt het terug op een gewone download.
 * @returns {Promise<'gedeeld'|'gedownload'|'afgebroken'>}
 */
async function bewaar(name, text) {
  for (const file of shareKandidaten(name, text)) {
    try {
      await navigator.share({ files: [file], title: 'Muntenmap back-up' });
      return 'gedeeld';
    } catch (err) {
      // Het deelmenu wegtikken is geen fout, maar wel een reden om te stoppen.
      if (err && err.name === 'AbortError') return 'afgebroken';
      // Iets anders ging mis: volgende kandidaat, en anders downloaden.
    }
  }
  download(name, text);
  return 'gedownload';
}

/**
 * Welke bestandsvorm mag dit toestel delen?
 *
 * Elk platform heeft een eigen lijst met deelbare bestandstypen, en JSON staat daar
 * niet altijd op — op iOS meestal niet. Platte tekst mag wél overal. De inhoud is in
 * beide gevallen dezelfde JSON, alleen de naam en het type verschillen; het terugzetten
 * accepteert daarom ook .txt.
 */
function shareKandidaten(name, text) {
  if (!navigator.canShare) return [];
  const opties = [
    new File([text], name, { type: 'application/json' }),
    new File([text], name.replace(/\.json$/, '.txt'), { type: 'text/plain' }),
  ];
  return opties.filter((f) => {
    try { return navigator.canShare({ files: [f] }); } catch { return false; }
  });
}

export async function view(root, setHead) {
  setHead('Meer', 'Back-up en verantwoording');

  const [owned, status, estimate, persisted] = await Promise.all([
    db.ownedIds(),
    db.backupStatus({ drempel: 3, dagen: 7 }),
    db.storageEstimate(),
    navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(null),
  ]);
  const { changes, lastExportAt: lastExport, days } = status;

  const ouderdom = !lastExport
    ? 'nog nooit'
    : days === 0 ? 'vandaag' : days === 1 ? 'gisteren' : `${days} dagen geleden`;

  // Kan dit toestel bestanden delen? Dan is het deelmenu handiger dan een download.
  const kanDelen = shareKandidaten('proef.json', '{}').length > 0;

  // -- back-up
  root.append(el('p', { class: 'section-title', text: 'Back-up' }));
  root.append(el('div', { class: 'card' },
    el('p', { class: 'prose', style: 'margin:0 0 12px',
      html: `Je verzameling staat alleen op dit apparaat. Bewaar het back-upbestand ergens veilig, `
          + `bijvoorbeeld in OneDrive of Google Drive.`
          + (kanDelen
            ? ` Je krijgt het deelmenu van je telefoon, waarin je OneDrive kunt kiezen.`
            : ` Het bestand wordt naar je downloadmap opgeslagen.`)
          + `<br><br>`
          + `<b>${owned.size}</b> munten afgevinkt · laatste back-up: <b>${ouderdom}</b>`
          + (lastExport ? ` <span style="color:var(--text-mute)">(${fmtDate(lastExport)})</span>` : '')
          + (changes
            ? `<br><span style="color:var(--warn)">${changes === 1 ? '1 wijziging' : changes + ' wijzigingen'} nog niet bewaard</span>`
            : '')
          + (status.nodig ? `<br><b style="color:var(--warn)">Tijd voor een back-up.</b>` : '') }),
    el('div', { class: 'btn-row' },
      el('button', {
        class: 'btn btn-gold btn-wide', type: 'button',
        text: kanDelen ? 'Back-up opslaan of versturen' : 'Back-up downloaden',
        onclick: async (e) => {
          e.currentTarget.disabled = true;
          try {
            const data = await db.exportBackup();
            const stamp = new Date().toISOString().slice(0, 10);
            const hoe = await bewaar(`muntenmap-backup-${stamp}.json`, JSON.stringify(data));
            if (hoe === 'afgebroken') {
              toast('Geen back-up gemaakt');
              return;                       // niets bewaard, dus niet als back-up tellen
            }
            await db.markExported();
            toast(hoe === 'gedeeld' ? 'Back-up verstuurd' : 'Back-up gedownload');
            rerender();
          } finally {
            e.currentTarget.disabled = false;
          }
        },
      }),
      el('button', {
        class: 'btn btn-wide', type: 'button', text: 'Back-up terugzetten',
        onclick: () => {
          const input = el('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', style: 'display:none' });
          input.addEventListener('change', async () => {
            const file = input.files && input.files[0];
            input.remove();
            if (!file) return;
            if (!confirm('Dit vervangt je huidige verzameling op dit apparaat door de inhoud van het bestand. Doorgaan?')) return;
            try {
              const n = await db.importBackup(JSON.parse(await file.text()));
              toast(`${n} munten teruggezet`);
              document.dispatchEvent(new CustomEvent('collection-changed'));
              rerender();
            } catch (err) {
              alert('Terugzetten mislukt: ' + err.message);
            }
          }, { once: true });
          document.body.append(input);
          input.click();
        },
      }))));

  // -- offline
  root.append(el('p', { class: 'section-title', text: 'Offline gebruiken' }));
  const offlineStatus = el('p', { class: 'prose', style: 'margin:0 0 12px',
    text: 'De app en de catalogus werken al offline. Zet ook alle muntfoto\'s klaar '
        + '(ongeveer 30 MB) als je zonder bereik wilt kunnen bladeren — doe dit op wifi.' });
  root.append(el('div', { class: 'card' }, offlineStatus, el('button', {
    class: 'btn btn-wide', type: 'button', text: 'Alle muntfoto\'s offline zetten',
    onclick: async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const urls = cat.coins().filter((x) => x.imageUrl)
        .flatMap((x) => [`img/thumb/${x.image}.webp`, `img/full/${x.image}.webp`]);
      try {
        const cache = await caches.open('muntenmap-bulk');
        let done = 0;
        for (let i = 0; i < urls.length; i += 20) {
          await cache.addAll(urls.slice(i, i + 20));
          done = Math.min(urls.length, i + 20);
          offlineStatus.textContent = `Bezig: ${done} van ${urls.length} afbeeldingen…`;
        }
        offlineStatus.textContent = `Klaar. Alle ${urls.length} afbeeldingen staan offline klaar.`;
        toast('Alles offline beschikbaar');
      } catch (err) {
        offlineStatus.textContent = 'Niet alles kon worden opgeslagen: ' + err.message;
        btn.disabled = false;
      }
    },
  })));

  // -- opslag
  root.append(el('p', { class: 'section-title', text: 'Opslag op dit apparaat' }));
  const storageCard = el('div', { class: 'card' },
    el('p', { class: 'prose', style: 'margin:0',
      html: (estimate ? `Gebruikt: <b>${fmtBytes(estimate.usage || 0)}</b> van ongeveer ${fmtBytes(estimate.quota || 0)} beschikbaar.<br>` : '')
          + (persisted === true
            ? 'De browser is gevraagd deze gegevens te bewaren en heeft dat toegezegd.'
            : 'De browser heeft nog niet toegezegd deze gegevens permanent te bewaren. '
              + 'Zet de app op je beginscherm, tik hieronder op de knop, en maak regelmatig een back-up.')
          + '<br><br><span style="color:var(--text-mute)">Op een iPhone mag het systeem de opslag van een app '
          + 'opruimen die zeven dagen niet geopend is. Gebruik je de app maar af en toe, dan is een back-up in '
          + 'OneDrive of Drive je enige echte zekerheid.</span>' }));
  if (persisted !== true) {
    storageCard.append(el('button', {
      class: 'btn btn-wide', type: 'button', style: 'margin-top:12px', text: 'Vraag de browser om te bewaren',
      onclick: async (e) => {
        const ok = await db.requestPersistence();
        toast(ok ? 'De browser bewaart je gegevens nu' : 'De browser gaf geen toestemming');
        e.currentTarget.disabled = true;
      },
    }));
  }
  root.append(storageCard);

  // -- catalogus
  const c = cat.catalog();
  root.append(el('p', { class: 'section-title', text: 'Catalogus' }));
  root.append(el('div', { class: 'card' },
    el('p', { class: 'prose', style: 'margin:0',
      html: `<b>${c.counts.total}</b> munten: ${c.counts.regular} reguliere nationale zijden en `
          + `${c.counts.commemorative} herdenkingsmunten, van ${c.counts.issuers} uitgevers. `
          + `Jaren ${c.years[0]} tot en met ${c.years[c.years.length - 1]}.<br>`
          + `Versie van de catalogus: ${c.version}.` })));

  // -- bron
  root.append(el('p', { class: 'section-title', text: 'Bron en verantwoording' }));
  root.append(el('div', { class: 'card' },
    el('p', { class: 'prose', style: 'margin:0' },
      'Alle muntafbeeldingen, beschrijvingen, oplagecijfers en uitgiftedata komen van de ',
      el('a', { href: 'https://www.ecb.europa.eu/euro/coins/html/index.en.html', target: '_blank', rel: 'noopener', text: 'Europese Centrale Bank' }),
      '. De ECB staat vrij hergebruik toe mits de bron wordt vermeld. Deze app is niet van de ECB '
      + 'en houdt bewust geen muntwaardes bij.')));

  // -- alles wissen
  root.append(el('p', { class: 'section-title', text: 'Opnieuw beginnen' }));
  root.append(el('button', {
    class: 'btn btn-wide', type: 'button', text: 'Mijn verzameling wissen',
    onclick: async () => {
      if (!confirm('Alle vinkjes, notities en foto\'s op dit apparaat worden gewist. Dit kan niet ongedaan worden gemaakt. Doorgaan?')) return;
      await db.wipe();
      toast('Verzameling gewist');
      document.dispatchEvent(new CustomEvent('collection-changed'));
      rerender();
    },
  }));

  // app.js luistert hierop en tekent het huidige scherm opnieuw.
  function rerender() {
    document.dispatchEvent(new CustomEvent('rerender'));
  }
}
