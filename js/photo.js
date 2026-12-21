// Eigen foto van een munt maken of kiezen, en klein maken voor opslag.
//
// <input type="file" capture="environment"> opent op zowel iOS als Android direct
// de camera, zonder dat de app om cameratoestemming hoeft te vragen. De foto wordt
// eerst verkleind: een telefoonfoto is al gauw 4 MB, na verkleinen zo'n 150 kB.

const MAX_SIDE = 1200;
const QUALITY = 0.85;

/** Laat een bestand kiezen; geeft null als de gebruiker annuleert. */
export function pick({ accept = 'image/*', camera = false } = {}) {
  return new Promise((resolve) => {
    // Een eerder, stilletjes geannuleerd keuzeveld opruimen (oudere Safari meldt dat niet).
    document.querySelectorAll('input[data-pick]').forEach((n) => n.remove());

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.dataset.pick = '';
    if (camera) input.capture = 'environment';
    input.style.display = 'none';
    document.body.appendChild(input);
    const klaar = (file) => { input.remove(); resolve(file); };
    input.addEventListener('change', () => klaar((input.files && input.files[0]) || null), { once: true });
    input.addEventListener('cancel', () => klaar(null), { once: true });
    input.click();
  });
}

/** Verkleint een afbeelding naar maximaal MAX_SIDE px en geeft een JPEG-blob terug. */
export async function shrink(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Deze foto kan niet worden gelezen. Probeer een andere.');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob) throw new Error('De foto kon niet worden verwerkt.');
  return blob;
}
