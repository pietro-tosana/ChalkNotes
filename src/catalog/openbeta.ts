// SPDX-License-Identifier: AGPL-3.0-only
import type { CatalogRef } from '../model/types';
import type { CatalogPlace, LatLon } from './types';

/**
 * OpenBeta (openbeta.io): open GraphQL API, data in the public domain (CC0). Rich in the USA,
 * still thin in Europe. Areas form a tree (country › region › … › crag › sector); leaf areas hold
 * the climbs. Only areas can be searched by name; climbs are reached by opening their area.
 */

export const OPENBETA_ENDPOINT = 'https://api.openbeta.io';

const AREA_FIELDS = 'uuid area_name pathTokens ancestors totalClimbs metadata { lat lng leaf isBoulder }';

export const SEARCH_AREAS = `query Search($q: String!) {
  areas(filter: { area_name: { match: $q } }, limit: 25) { ${AREA_FIELDS} }
}`;

export const CRAGS_NEAR = `query Near($lat: Float, $lng: Float, $max: Int) {
  cragsNear(lnglat: { lat: $lat, lng: $lng }, maxDistance: $max, includeCrags: true) { crags { ${AREA_FIELDS} } }
}`;

export const AREA_CHILDREN = `query Children($uuid: ID) {
  area(uuid: $uuid) {
    children { ${AREA_FIELDS} }
    climbs { uuid name grades { french font uiaa yds vscale } type { bouldering } metadata { lat lng } }
  }
}`;

export const nearVariables = ({ lat, lon }: LatLon, radiusM: number) => ({ lat, lng: lon, max: Math.round(radiusM) });

export interface ObArea {
  uuid: string;
  area_name: string;
  pathTokens?: (string | null)[] | null;
  ancestors?: (string | null)[] | null;
  totalClimbs?: number | null;
  metadata?: { lat?: number | null; lng?: number | null; leaf?: boolean | null; isBoulder?: boolean | null } | null;
}

export interface ObClimb {
  uuid: string;
  name: string;
  grades?: { french?: string | null; font?: string | null; uiaa?: string | null; yds?: string | null; vscale?: string | null } | null;
  type?: { bouldering?: boolean | null } | null;
  metadata?: { lat?: number | null; lng?: number | null } | null;
}

const coords = (m?: { lat?: number | null; lng?: number | null } | null) =>
  typeof m?.lat === 'number' && typeof m.lng === 'number' && !(m.lat === 0 && m.lng === 0) ? { lat: m.lat, lon: m.lng } : {};

/**
 * Parents from the path, nearest first. `pathTokens`/`ancestors` go root → area and end with the
 * area itself; the root (the country) is dropped: it never names a crag.
 */
function parentsFromPath(a: ObArea): CatalogRef[] {
  const names = (a.pathTokens ?? []).map((x) => x ?? '');
  const ids = (a.ancestors ?? []).map((x) => x ?? '');
  if (names.length !== ids.length) return [];
  if (ids[ids.length - 1] === a.uuid) {
    names.pop();
    ids.pop();
  }
  const out: CatalogRef[] = [];
  for (let i = ids.length - 1; i >= 1; i--) {
    if (ids[i] && names[i]) out.push({ source: 'openbeta', id: ids[i]!, kind: 'area', name: names[i]! });
  }
  return out;
}

export function parseArea(a: ObArea, parents?: CatalogRef[]): CatalogPlace {
  return {
    source: 'openbeta',
    id: a.uuid,
    kind: a.metadata?.leaf ? 'crag' : 'area',
    name: a.area_name.trim(),
    ...coords(a.metadata),
    parents: parents ?? parentsFromPath(a),
    ...(a.metadata?.isBoulder ? { boulder: true } : {}),
    ...(typeof a.totalClimbs === 'number' && a.totalClimbs > 0 ? { routes: a.totalClimbs } : {}),
  };
}

export function parseClimb(c: ObClimb, parents: CatalogRef[]): CatalogPlace {
  const g = c.grades ?? {};
  const boulder = !!c.type?.bouldering;
  const grade = (boulder ? (g.font ?? g.vscale) : (g.french ?? g.uiaa ?? g.yds)) ?? g.french ?? g.font ?? undefined;
  return {
    source: 'openbeta',
    id: c.uuid,
    kind: 'route',
    name: c.name.trim(),
    ...coords(c.metadata),
    parents,
    ...(grade ? { grade } : {}),
    ...(boulder ? { boulder: true } : {}),
  };
}

export function parseSearch(data: { areas?: (ObArea | null)[] | null }): CatalogPlace[] {
  return (data.areas ?? []).filter((a): a is ObArea => !!a?.uuid && !!a.area_name).map((a) => parseArea(a));
}

export function parseNear(data: { cragsNear?: ({ crags?: (ObArea | null)[] | null } | null)[] | null }): CatalogPlace[] {
  const seen = new Set<string>();
  const out: CatalogPlace[] = [];
  for (const bucket of data.cragsNear ?? []) {
    for (const a of bucket?.crags ?? []) {
      if (!a?.uuid || !a.area_name || seen.has(a.uuid)) continue;
      seen.add(a.uuid);
      out.push(parseArea(a));
    }
  }
  return out;
}

export function parseChildren(
  data: { area?: { children?: (ObArea | null)[] | null; climbs?: (ObClimb | null)[] | null } | null },
  parent: CatalogPlace,
): CatalogPlace[] {
  const chain: CatalogRef[] = [{ source: parent.source, id: parent.id, kind: parent.kind, name: parent.name }, ...parent.parents];
  const areas = (data.area?.children ?? []).filter((a): a is ObArea => !!a?.uuid && !!a.area_name).map((a) => parseArea(a, chain));
  const climbs = (data.area?.climbs ?? []).filter((c): c is ObClimb => !!c?.uuid && !!c.name).map((c) => parseClimb(c, chain));
  return [...areas, ...climbs];
}
