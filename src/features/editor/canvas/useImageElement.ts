// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react';
import { images } from '../../../db/images';

/** Loads a stored photo Blob into a decoded <img>, or null while loading / missing. */
export function useImageElement(imageId: string | undefined): HTMLImageElement | null {
  const [img, setImg] = useState<{ id: string; el: HTMLImageElement } | null>(null);

  useEffect(() => {
    if (!imageId) return;
    let cancelled = false;
    let url: string | undefined;
    void (async () => {
      const blob = await images.getBlob(imageId);
      if (!blob || cancelled) return;
      url = URL.createObjectURL(blob);
      const el = new Image();
      el.src = url;
      try {
        await el.decode();
      } catch (err) {
        console.error('Photo could not be decoded', err);
        return;
      }
      if (!cancelled) setImg({ id: imageId, el });
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [imageId]);

  return img && img.id === imageId ? img.el : null;
}
