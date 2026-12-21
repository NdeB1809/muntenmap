// Back-up, opslagstatus en verantwoording.

import * as cat from '../catalog.js';
import * as db from '../db.js';
import { pick } from '../photo.js';
import { el, kop, plural, toast } from '../ui.js';

const BULK = 'muntenmap-bulk';     // zelfde naam als BULK_CACHE in sw.js

const fmtBytes = (n) => (n > 1e9 ? `${(n / 1e9).toFixed(0)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.round(n / 1e3)} kB`);
const fmtDate = (iso) => new Date(iso).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
const meld = (naam) => document.dispatchEvent(new CustomEvent(naam));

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

/** Een knop die tijdens zijn werk uit staat en daarna altijd weer aan gaat. */
function knop(tekst, werk, klasse = '') {
  const b = el('button', { class: `btn btn-wide ${klasse}`, type: 'button', text: tekst });
  b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      await werk(b);
    } catch (err) {
      console.error(err);
      alert(err.message || 'Er ging iets mis.');
    } finally {
      b.disabled = false;
    }
  });
  return b;
}

async function maakBackup() {
  const data = await db.exportBackup();
  const hoe = await bewaar(`muntenmap-backup-${new Date().toLocaleDateString('sv-SE')}.json`, JSON.stringify(data));
  if (hoe === 'afgebroken') {
    toast('Geen back-up gemaakt');               // niets bewaard, dus niet als back-up tellen
    return;
  }
  await db.markExported();
  toast(hoe === 'gedeeld' ? 'Back-up verstuurd' : 'Back-up gedownload');
  meld('rerender');
}

async function zetTerug() {
  const file = await pick({ accept: '.json,.txt,application/json,text/plain' });
  if (!file) return;
  const data = db.leesBackup(await file.text());
  const nu = (await db.ownedIds()).size;
  const van = data.exportedAt ? ` van ${fmtDate(data.exportedAt)}` : '';
  // Beide aantallen noemen: een te oude back-up herken je daaraan meteen.
  if (!confirm(`Deze back-up${van} bevat ${plural(data.owned.length, 'munt', 'munten')}`
    + `${data.photos.length ? ` en ${plural(data.photos.length, 'foto', "foto's")}` : ''}.\n\n`
    + `Op dit apparaat staan er nu ${nu}. Die worden vervangen. Doorgaan?`)) return;

  const { munten, fotosMislukt } = await db.importBackup(data);
  await db.migreerIds(cat.resolveId);
  toast(`${plural(munten, 'munt', 'munten')} teruggezet`
    + (fotosMislukt ? `; ${plural(fotosMislukt, 'foto was', "foto's waren")} onleesbaar` : ''));
  meld('collection-changed');
  meld('rerender');
}

/** Welke muntfoto's staan nog niet offline klaar? */
async function offlineStand() {
  const urls = [...cat.coins().filter((c) => c.imageUrl).map((c) => c.image), 'common-oud', 'common-nieuw']
    .flatMap((i) => [`img/thumb/${i}.webp`, `img/full/${i}.webp`]);
  const cache = await caches.open(BULK);
  const heb = new Set((await cache.keys()).map((r) => r.url));
  return { cache, totaal: urls.length, mist: urls.filter((u) => !heb.has(new URL(u, document.baseURI).href)) };
}

export async function view(root, setHead) {
  setHead('Meer', 'Back-up en instellingen');

  const kanCache = 'caches' in window;
  const [owned, status, estimate, persisted, offline, versie] = await Promise.all([
    db.ownedIds(),
    db.backupStatus({ drempel: 3, dagen: 7 }),
    db.storageEstimate().catch(() => null),
    navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : null,
    kanCache ? offlineStand().catch(() => null) : null,
    kanCache ? caches.keys().then((ks) => ks.map((k) => (/^muntenmap-shell-(v\d+)$/.exec(k) || [])[1]).filter(Boolean).pop()) : null,
  ]);
  const { changes, lastExportAt, days } = status;

  // -- back-up
  const ouderdom = !lastExportAt ? 'Op dit apparaat is nog geen back-up gemaakt'
    : `Laatste back-up ${days === 0 ? 'vandaag' : days === 1 ? 'gisteren' : `${days} dagen geleden`}`;
  const veilig = !!lastExportAt && !changes;
  const kanDelen = shareKandidaten('proef.json', '{}').length > 0;

  root.append(kop('Back-up'), el('div', { class: 'card' },
    el('div', { class: 'status ' + (veilig ? 'goed' : status.nodig || (owned.size && !lastExportAt) ? 'let-op' : '') },
      el('b', { text: veilig ? 'Alles staat in je back-up'
        : changes ? `${plural(changes, 'wijziging', 'wijzigingen')} nog niet bewaard`
          : owned.size ? 'Maak een back-up van je verzameling' : 'Nog niets te bewaren' }),
      el('span', { text: ouderdom + (lastExportAt ? ` (${fmtDate(lastExportAt)})` : '') })),
    el('p', { class: 'prose' }, `Je ${plural(owned.size, 'munt staat', 'munten staan')} alleen op dit apparaat. Bewaar het `
      + `back-upbestand ergens anders, bijvoorbeeld in OneDrive of Google Drive. `
      + (kanDelen ? 'Je kiest zelf waarheen in het deelmenu van je telefoon.' : 'Het bestand komt in je downloadmap.')),
    el('div', { class: 'btn-row' },
      knop(kanDelen ? 'Back-up opslaan of versturen' : 'Back-up downloaden', maakBackup, 'btn-gold'),
      knop('Back-up terugzetten', zetTerug))));

  // -- offline
  if (offline) {
    const tekst = el('p', { class: 'prose' });
    const toon = (mist) => {
      tekst.textContent = !mist ? 'De hele app werkt zonder internet, inclusief alle muntfoto\'s.'
        : `De app en de catalogus werken al zonder internet. Van de muntfoto's ${mist === offline.totaal ? 'staat nog niets' : `staan er nog ${mist} niet`} klaar`
          + `${mist === offline.totaal ? ' (samen ongeveer 30 MB)' : ''}. Doe dit op wifi.`;
    };
    toon(offline.mist.length);
    const kaart = el('div', { class: 'card' }, tekst);
    if (offline.mist.length) {
      const b = knop('Muntfoto\'s offline zetten', async () => {
        const mislukt = [];
        const rij = [...offline.mist];
        let klaar = 0;
        const werker = async () => {
          for (let u = rij.shift(); u; u = rij.shift()) {
            try {
              const res = await fetch(u);
              if (!res.ok) throw new Error(res.status);
              await offline.cache.put(u, res);
            } catch { mislukt.push(u); }
            klaar += 1;
            if (klaar % 10 === 0) tekst.textContent = `Bezig: ${klaar} van ${offline.mist.length} foto's…`;
          }
        };
        await Promise.all(Array.from({ length: 8 }, werker));
        offline.mist = mislukt;
        toon(mislukt.length);
        toast(mislukt.length ? `${mislukt.length} foto's zijn niet gelukt; probeer het nog eens` : 'Alles staat offline klaar');
        if (!mislukt.length) b.remove();
      });
      kaart.append(b);
    }
    root.append(kop('Zonder internet'), kaart);
  }

  // -- opslag
  const opslag = el('div', { class: 'card' },
    el('p', { class: 'prose' },
      persisted === true
        ? 'De browser heeft toegezegd je gegevens niet zomaar op te ruimen.'
        : 'De browser heeft nog niet toegezegd je gegevens te bewaren. Zet de app op je beginscherm en maak regelmatig een back-up.',
      estimate && ` In gebruik: ${fmtBytes(estimate.usage || 0)}.`),
    el('p', { class: 'prose muted', text: 'Op een iPhone mag het systeem de opslag opruimen van een app die zeven dagen niet geopend is. '
      + 'Gebruik je de app maar af en toe, dan is een back-up elders je enige echte zekerheid.' }));
  if (persisted === false) {
    opslag.append(knop('Vraag de browser om te bewaren', async () => {
      toast(await db.requestPersistence() ? 'De browser bewaart je gegevens nu' : 'De browser gaf geen toestemming');
      meld('rerender');
    }));
  }
  root.append(kop('Opslag op dit apparaat'), opslag);

  // -- catalogus en bron
  const c = cat.catalog();
  root.append(kop('Over deze app'), el('div', { class: 'card' },
    el('p', { class: 'prose' }, el('b', { text: `${c.counts.total} munten` }),
      ` van ${c.counts.issuers} uitgevers: ${c.counts.regular} reguliere nationale zijden en ${c.counts.commemorative} `
      + `herdenkingsmunten, van ${c.years[0]} tot en met ${c.years[c.years.length - 1]}.`),
    el('p', { class: 'prose' },
      'Alle muntafbeeldingen, beschrijvingen, oplagen en uitgiftedata komen van de ',
      el('a', { href: 'https://www.ecb.europa.eu/euro/coins/html/index.en.html', target: '_blank', rel: 'noopener', text: 'Europese Centrale Bank' }),
      ', die hergebruik toestaat mits de bron wordt vermeld. Deze app is niet van de ECB en houdt bewust geen muntwaardes bij.'),
    el('p', { class: 'prose muted', text: `Catalogus ${c.version}${versie ? ` · app ${versie}` : ''}` })));

  // -- alles wissen
  root.append(kop('Opnieuw beginnen'), knop('Mijn verzameling wissen', async () => {
    if (!confirm(`Alle ${plural(owned.size, 'munt', 'munten')}, notities en foto's op dit apparaat worden gewist. `
      + `Dit kan niet ongedaan worden gemaakt.${changes ? `\n\nLet op: ${plural(changes, 'wijziging staat', 'wijzigingen staan')} nog niet in een back-up.` : ''}`
      + '\n\nDoorgaan?')) return;
    await db.wipe();
    toast('Verzameling gewist');
    meld('collection-changed');
    meld('rerender');
  }, 'btn-danger'));
}
