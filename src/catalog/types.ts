// SPDX-License-Identifier: AGPL-3.0-only
import type { CatalogRef, CatalogSource, PlaceKind } from '../model/types';

/**
 * One search result from a crag catalog, the same shape whatever the source.
 * Only what is picked is stored on a project (as `CatalogRef`s in `meta.location`).
 */
export interface CatalogPlace {
  source: CatalogSource;
  /** Id in the source: OSM "node/123", OpenBeta uuid. */
  id: string;
  kind: PlaceKind;
  name: string;
  lat?: number;
  lon?: number;
  /** The places it is in, nearest first (sector, crag, area…). Empty when unknown. */
  parents: CatalogRef[];
  /** Grade as written in the source, for display. Routes only. */
  grade?: string;
  /** True for boulders and boulder problems, when the source says so. */
  boulder?: boolean;
  /** Number of routes inside, when the source says so (areas and crags). */
  routes?: number;
}

export interface LatLon {
  lat: number;
  lon: number;
}

/** A source that could not answer (offline, timeout, server busy). */
export class CatalogError extends Error {
  constructor(
    readonly source: CatalogSource,
    message: string,
  ) {
    super(message);
    this.name = 'CatalogError';
  }
}

export const refOf = (p: CatalogPlace): CatalogRef => ({ source: p.source, id: p.id, kind: p.kind, name: p.name });
