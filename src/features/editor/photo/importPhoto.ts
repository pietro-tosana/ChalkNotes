// SPDX-License-Identifier: AGPL-3.0-only
import type { Size } from '../../../model/geometry';

/** Long side cap at import: keeps iOS canvas memory in check. */
export const MAX_PHOTO_SIDE = 2048;

/** Scales a size down (never up) so its long side is at most `max`, rounded to whole pixels. */
export function fitWithin(size: Size, max = MAX_PHOTO_SIDE): Size {
  const k = Math.min(1, max / Math.max(size.width, size.height));
  return { width: Math.max(1, Math.round(size.width * k)), height: Math.max(1, Math.round(size.height * k)) };
}

/**
 * The largest centred square of an image: what a round profile photo shows. `side` is the
 * square's size in the source, `x`/`y` its top-left corner.
 */
export function centerSquare(size: Size): { x: number; y: number; side: number } {
  const side = Math.min(size.width, size.height);
  return { x: Math.round((size.width - side) / 2), y: Math.round((size.height - side) / 2), side };
}

/** Side of the profile photo: a tap opens it as wide as the phone, so sharp there too (100-300 KB). */
export const AVATAR_SIDE = 1080;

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
  return encode(file, (img) => {
    const size = fitWithin({ width: img.naturalWidth, height: img.naturalHeight }, max);
    return { size, source: { x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight } };
  });
}

/** The profile photo: the centred square of the picked photo, `side` px, upright, as JPEG. */
export async function importSquarePhoto(file: Blob, side = AVATAR_SIDE): Promise<ImportedPhoto> {
  return encode(file, (img) => {
    const sq = centerSquare({ width: img.naturalWidth, height: img.naturalHeight });
    const out = Math.min(side, sq.side);
    return { size: { width: out, height: out }, source: { x: sq.x, y: sq.y, width: sq.side, height: sq.side } };
  });
}

type Plan = (img: HTMLImageElement) => { size: Size; source: { x: number; y: number; width: number; height: number } };

async function encode(file: Blob, plan: Plan): Promise<ImportedPhoto> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const { size, source } = plan(img);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas not available');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, source.x, source.y, source.width, source.height, 0, 0, size.width, size.height);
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
