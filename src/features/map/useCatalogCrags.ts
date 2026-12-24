// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react';
import { cragsInBox, type Box } from '../../catalog/catalog';
import type { CatalogPlace } from '../../catalog/types';
import type { MapViewState } from './geo';

/** Below this zoom the catalog would list hundreds of crags: the climber zooms in first. */
export const CRAGS_MIN_ZOOM = 8;
/** Kept in memory as the climber wanders: the newest ones win. */
const MAX_CRAGS = 1500;

export const placeKey = (p: CatalogPlace) => `${p.source}:${p.id}`;

const located = (p: CatalogPlace) => p.kind !== 'route' && p.lat !== undefined && p.lon !== undefined;

/**
 * The crags of our static catalog under the map, loaded as it moves once zoomed in to
 * `CRAGS_MIN_ZOOM` (plain JSON tiles next to the app: no request to the public servers).
 * `add` puts more in (search results, a live "Search this area").
 */
export function useCatalogCrags(view: MapViewState | null, seed: CatalogPlace[] = []) {
  const [places, setPlaces] = useState<Map<string, CatalogPlace>>(() => {
    const m = new Map<string, CatalogPlace>();
    for (const p of seed) if (located(p)) m.set(placeKey(p), p);
    return m;
  });

  const add = (found: CatalogPlace[]) =>
    setPlaces((prev) => {
      const fresh = found.filter(located);
      if (!fresh.length) return prev;
      const next = new Map(prev);
      for (const p of fresh) {
        // Moved to the end: the newest stay when the climber wanders far.
        next.delete(placeKey(p));
        next.set(placeKey(p), p);
      }
      while (next.size > MAX_CRAGS) next.delete(next.keys().next().value!);
      return next;
    });

  const zoomedIn = !!view && view.zoom >= CRAGS_MIN_ZOOM;
  const boxKey = view && zoomedIn ? view.bounds.map((v) => v.toFixed(2)).join(',') : '';
  useEffect(() => {
    if (!boxKey || !view) return;
    let live = true;
    void cragsInBox(view.bounds as Box).then((found) => live && found && add(found));
    return () => {
      live = false;
    };
  }, [boxKey]);

  return { places, add, zoomedIn };
}
