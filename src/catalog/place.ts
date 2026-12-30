// SPDX-License-Identifier: AGPL-3.0-only
import type { ProjectLocation } from '../model/types';
import type { CatalogPlace } from './types';

/** The crag (or sector, area) a project is linked to, whether a route of it was picked or not. */
export function cragOf(loc: ProjectLocation | undefined): CatalogPlace | null {
  const i = loc?.refs.findIndex((r) => r.kind !== 'route') ?? -1;
  if (!loc || i < 0) return null;
  return {
    ...loc.refs[i]!,
    parents: loc.refs.slice(i + 1),
    ...(loc.lat !== undefined && loc.lon !== undefined && loc.coordsFrom === 'catalog' ? { lat: loc.lat, lon: loc.lon } : {}),
  };
}
