import type { Size } from '../../../model/geometry';

/** Long side cap at import: keeps iOS canvas memory in check. */
export const MAX_PHOTO_SIDE = 2048;

/** Scales a size down (never up) so its long side is at most `max`, rounded to whole pixels. */
export function fitWithin(size: Size, max = MAX_PHOTO_SIDE): Size {
  const k = Math.min(1, max / Math.max(size.width, size.height));
  return { width: Math.max(1, Math.round(size.width * k)), height: Math.max(1, Math.round(size.height * k)) };
}

export interface ImportedPhoto {
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Decodes a picked file, applies its EXIF orientation and re-encodes it as JPEG
 * with the long side ≤ `max` (2048 px for a wall). Browsers apply EXIF orientation when an <img>
 * is decoded (CSS `image-orientation: from-image`, the default everywhere since
 * Safari 13.1 / Chrome 81), so drawing the decoded image gives an upright photo.
 */
export async function importPhoto(file: Blob, max = MAX_PHOTO_SIDE): Promise<ImportedPhoto> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const size = fitWithin({ width: img.naturalWidth, height: img.naturalHeight }, max);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas not available');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    // Release the canvas memory right away (iOS keeps a global budget).
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) throw new Error('Could not encode the photo');
    return { blob, ...size };
  } finally {
    URL.revokeObjectURL(url);
  }
}
