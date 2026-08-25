// Eigen foto van een munt maken en klein maken voor opslag.
//
// <input type="file" capture="environment"> opent op zowel iOS als Android direct
// de camera, zonder dat de app om cameratoestemming hoeft te vragen. De foto wordt
// eerst verkleind: een telefoonfoto is al gauw 4 MB, na verkleinen zo'n 150 kB.

const MAX_SIDE = 1200;
const QUALITY = 0.85;

/** Opent de camera (of fotobibliotheek) en geeft het gekozen bestand terug. */
export function pick() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      input.remove();
      resolve(file || null);
    }, { once: true });
    // Safari geeft geen 'cancel'-event; het element blijft dan tot de volgende poging staan.
    input.click();
  });
}

/** Verkleint een afbeelding naar maximaal MAX_SIDE px en geeft een JPEG-blob terug. */
export async function shrink(file) {
  const bitmap = await createImageBitmap(file);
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

export async function capture() {
  const file = await pick();
  if (!file) return null;
  return shrink(file);
}
