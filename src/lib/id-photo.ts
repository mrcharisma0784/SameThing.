/** A photo that cannot be used; the message tells the person what to fix before retaking it. */
export class IdPhotoQualityError extends Error {}

const MAX_SIDE = 640;

/** Reads the picture at a small size as grayscale so the checks stay fast on phones. */
function sample(bitmap: ImageBitmap) {
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  }
  return { gray, w, h };
}

/**
 * Looks for the usual reasons an ID card photo cannot be read: too dark, washed out or glared,
 * blurry, no visible detail, wrong orientation, or the card filling too little of the frame.
 * Returns the first problem as a plain sentence, or null when the photo looks usable.
 */
export function findIdPhotoProblem(bitmap: ImageBitmap): string | null {
  if (Math.max(bitmap.width, bitmap.height) < 800) {
    return "That photo is too small to read the card. Take it again closer, or choose a larger picture.";
  }
  if (bitmap.height > bitmap.width * 1.05) {
    return "The card should be photographed sideways (landscape) so it fills the frame. Turn the card or your phone and try again.";
  }

  const { gray, w, h } = sample(bitmap);
  const n = gray.length;

  let sum = 0;
  let bright = 0;
  for (let i = 0; i < n; i++) {
    sum += gray[i];
    if (gray[i] >= 250) bright++;
  }
  const mean = sum / n;
  let variance = 0;
  for (let i = 0; i < n; i++) variance += (gray[i] - mean) ** 2;
  const deviation = Math.sqrt(variance / n);

  if (mean < 55) return "The photo is too dark. Move to a brighter place and take it again.";
  if (mean > 225 || bright / n > 0.12) {
    return "There is glare or too much light on the card. Tilt it slightly away from the light and take it again.";
  }
  if (deviation < 22) {
    return "The card details are not visible. Use a plain, well-lit surface and take it again.";
  }

  // Sharpness: variance of a Laplacian over the centre, where the card text should be.
  const x0 = Math.round(w * 0.15);
  const x1 = Math.round(w * 0.85);
  const y0 = Math.round(h * 0.15);
  const y1 = Math.round(h * 0.85);
  let lapSum = 0;
  let lapSq = 0;
  let lapCount = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * w + x;
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      lapSum += lap;
      lapSq += lap * lap;
      lapCount++;
    }
  }
  const lapMean = lapSum / lapCount;
  const sharpness = lapSq / lapCount - lapMean * lapMean;
  if (sharpness < 40) {
    return "The photo is blurry, so the text cannot be read. Hold steady, let the camera focus and take it again.";
  }

  // Framing: where the strong edges (card outline and printed text) sit in the frame.
  const magnitude = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = gray[i + 1] - gray[i - 1];
      const gy = gray[i + w] - gray[i - w];
      magnitude[i] = Math.abs(gx) + Math.abs(gy);
    }
  }
  const sorted = Float32Array.from(magnitude).sort();
  const cut = sorted[Math.floor(n * 0.88)];
  if (cut > 0) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < n; i++) {
      if (magnitude[i] > cut) {
        xs.push(i % w);
        ys.push(Math.floor(i / w));
      }
    }
    if (xs.length > 50) {
      xs.sort((a, b) => a - b);
      ys.sort((a, b) => a - b);
      const minX = xs[Math.floor(xs.length * 0.02)];
      const maxX = xs[Math.floor(xs.length * 0.98)];
      const minY = ys[Math.floor(ys.length * 0.02)];
      const maxY = ys[Math.floor(ys.length * 0.98)];
      const fill = ((maxX - minX) * (maxY - minY)) / (w * h);
      if (fill < 0.4) {
        return "The card is too small in the picture. Move closer so the whole card fills the frame, then take it again.";
      }
    }
  }
  return null;
}

/** Re-encodes to a smaller JPEG after the quality checks. This also drops location and other camera metadata. */
export async function compressIdPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const problem = findIdPhotoProblem(bitmap);
    if (problem) throw new IdPhotoQualityError(problem);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}
