// SPDX-License-Identifier: AGPL-3.0-only
import type { CatalogRef, PlaceKind } from '../model/types';
import type { CatalogPlace, LatLon } from './types';

/**
 * OpenStreetMap climbing data through the Overpass API (public, CORS enabled, ODbL).
 * Tagging (wiki.openstreetmap.org/wiki/Climbing): `climbing=area` (region or crag with sectors),
 * `climbing=crag` (crag, sector or wall), `climbing=boulder`, `climbing=route_bottom` (a route as
 * a node) and `climbing=route` (a route as a way). Areas and crags are `type=site` relations whose
 * members are the routes and sub-crags; when a crag is a lone node or way, the routes are just
 * nearby. Query builders and the parser are pure, the fetch is in catalog.ts.
 */

/**
 * Public Overpass servers, tried in order. They are shared volunteer servers meant for light use
 * (a few dozen queries a day per app): fine for a personal notebook, not as the backend of a
 * public app. Crags and routes come from our static catalog first (static.ts), so Overpass is
 * left for crags without routes there and for when that catalog is missing.
 */
export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const PLACES = '^(area|crag|boulder)$';
const ROUTES = '^(route_bottom|route)$';
const HEADER = '[out:json][timeout:25];';
/**
 * Many crags are mapped only as a rock face used for climbing, without a `climbing=*` tag:
 * `natural=cliff` (or rock, stone, bare_rock) with `sport=climbing`. They count as crags.
 */
export const CLIFF_NATURAL = '^(cliff|rock|stone|bare_rock)$';
const cliffs = (filter: string) => `nwr["sport"~"climbing"]["natural"~"${CLIFF_NATURAL}"]${filter}`;

/**
 * Parents up to three levels (route → sector → crag → area), with their members so the parser can
 * link each hit to its parent. `out center` adds a centre to ways and relations.
 */
const parentsOf = (set: string) =>
  `(rel(bn.${set})["climbing"];rel(bw.${set})["climbing"];rel(br.${set})["climbing"];)->.p1;` +
  `rel(br.p1)["climbing"]->.p2;rel(br.p2)["climbing"]->.p3;(.p1;.p2;.p3;);out center;`;

/** Overpass regex for a typed name: letters, digits and spaces as they are, anything else matches any one character. */
export function nameRegex(query: string): string {
  return query
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N} ]/gu, '.');
}

/**
 * Crags and areas by name, worldwide (a small set: tens of thousands of elements). Routes are many
 * more, so they are searched by name only around a known position; elsewhere they are reached by
 * opening their crag.
 */
export function nameQuery(query: string, near?: LatLon, routesRadiusM = 30_000): string {
  const re = nameRegex(query);
  const routes = near
    ? `nwr["climbing"~"${ROUTES}"]["name"~"${re}",i](around:${Math.round(routesRadiusM)},${near.lat.toFixed(5)},${near.lon.toFixed(5)})->.routes;`
    : '()->.routes;';
  return (
    HEADER +
    `(nwr["climbing"~"${PLACES}"]["name"~"${re}",i];${cliffs(`["name"~"${re}",i]`)};)->.places;` +
    routes +
    `.places out center 30;.routes out center 30;(.places;.routes;)->.hits;` +
    parentsOf('hits')
  );
}

/** Routes by name around a known position, when the static catalog has none. */
export function routeNameQuery(query: string, near: LatLon, routesRadiusM = 30_000): string {
  const re = nameRegex(query);
  return (
    HEADER +
    `nwr["climbing"~"${ROUTES}"]["name"~"${re}",i](around:${Math.round(routesRadiusM)},${near.lat.toFixed(5)},${near.lon.toFixed(5)})->.routes;` +
    `.routes out center 30;` +
    parentsOf('routes')
  );
}

export function nearQuery({ lat, lon }: LatLon, radiusM: number): string {
  return (
    HEADER +
    `(nwr["climbing"~"${PLACES}"](around:${Math.round(radiusM)},${lat.toFixed(5)},${lon.toFixed(5)});` +
    `${cliffs(`["name"](around:${Math.round(radiusM)},${lat.toFixed(5)},${lon.toFixed(5)})`)};)->.places;` +
    `.places out center 60;` +
    parentsOf('places')
  );
}

/** What is inside a place: the members of its relation, or what is mapped around it. */
export function childrenQuery(place: Pick<CatalogPlace, 'id' | 'lat' | 'lon'>, radiusM = 250): string | null {
  const [type, num] = place.id.split('/');
  if (type === 'relation' && num) {
    return (
      HEADER +
      `rel(${num})->.c;(node(r.c)["climbing"];way(r.c)["climbing"];rel(r.c)["climbing"];);out center;`
    );
  }
  return place.lat === undefined || place.lon === undefined ? null : aroundQuery(place as LatLon, radiusM);
}

/** Fallback for crags without members: routes and sub-crags mapped around the point. */
export function aroundQuery({ lat, lon }: LatLon, radiusM = 250): string {
  return (
    HEADER +
    `nwr["climbing"~"^(area|crag|boulder|route_bottom|route)$"](around:${Math.round(radiusM)},${lat.toFixed(5)},${lon.toFixed(5)});out center;`
  );
}

/* ─────────────────────────── Parsing ─────────────────────────── */

export interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
  members?: { type: string; ref: number; role?: string }[];
}

const key = (type: string, id: number) => `${type}/${id}`;

/** Crags and areas inside a box (west, south, east, north): the map's "Search this area". */
export function boxQuery([w, s, e, n]: [number, number, number, number]): string {
  const box = `(${s.toFixed(5)},${w.toFixed(5)},${n.toFixed(5)},${e.toFixed(5)})`;
  return HEADER + `(nwr["climbing"~"${PLACES}"]${box};${cliffs(`["name"]${box}`)};)->.places;.places out center 200;` + parentsOf('places');
}

export function osmKind(tags: Record<string, string> | undefined): PlaceKind | null {
  if (!tags?.climbing && /(^|;)\s*climbing\s*(;|$)/.test(tags?.sport ?? '') && new RegExp(CLIFF_NATURAL).test(tags?.natural ?? '')) return 'crag';
  switch (tags?.climbing) {
    case 'area':
      return 'area';
    case 'crag':
    case 'boulder':
      return 'crag';
    case 'route_bottom':
    case 'route':
      return 'route';
    default:
      return null;
  }
}

const GRADE_KEYS = [
  'climbing:grade:french',
  'climbing:grade:french:mean',
  'climbing:grade:fb',
  'climbing:grade:font',
  'climbing:grade:uiaa',
  'climbing:grade:uiaa:mean',
  'climbing:grade:yds_class',
  'climbing:grade:v',
];

function osmGrade(tags: Record<string, string>): string | undefined {
  for (const k of GRADE_KEYS) if (tags[k]) return tags[k];
  return undefined;
}

const isBoulder = (tags: Record<string, string>) =>
  tags.climbing === 'boulder' ||
  tags['climbing:boulder'] === 'yes' ||
  (!tags['climbing:grade:french'] && !!(tags['climbing:grade:fb'] || tags['climbing:grade:font'] || tags['climbing:grade:v']));

const nameOf = (tags: Record<string, string>) => (tags.name ?? tags['name:it'] ?? tags['name:en'] ?? '').trim();

/**
 * Overpass JSON → places. `wanted` picks which elements are results (the others only give
 * parents); `extraParents` are the known parents of every result (children of a drilled place).
 */
export function parseOverpass(
  elements: OsmElement[],
  wanted: (el: OsmElement) => boolean = () => true,
  extraParents: CatalogRef[] = [],
): CatalogPlace[] {
  const byKey = new Map<string, OsmElement>();
  for (const el of elements) {
    const k = key(el.type, el.id);
    // The same element can come twice (as a hit and as a parent): keep the richer copy.
    const prev = byKey.get(k);
    byKey.set(k, prev ? { ...prev, ...el, members: el.members ?? prev.members, center: el.center ?? prev.center } : el);
  }

  // child key → parent relations that list it as a member
  const parentsByChild = new Map<string, OsmElement[]>();
  for (const el of byKey.values()) {
    if (el.type !== 'relation' || !osmKind(el.tags) || !el.members) continue;
    for (const m of el.members) {
      const k = key(m.type, m.ref);
      const list = parentsByChild.get(k) ?? [];
      list.push(el);
      parentsByChild.set(k, list);
    }
  }

  const refOf = (el: OsmElement): CatalogRef => ({
    source: 'osm',
    id: key(el.type, el.id),
    kind: osmKind(el.tags) ?? 'area',
    name: nameOf(el.tags ?? {}),
  });

  // Nearest parent first; a crag beats an area (a route in a sector that is also in the crag).
  const chain = (el: OsmElement): CatalogRef[] => {
    const out: CatalogRef[] = [];
    const seen = new Set([key(el.type, el.id)]);
    let cur = el;
    while (out.length < 4) {
      const parents = (parentsByChild.get(key(cur.type, cur.id)) ?? []).filter(
        (p) => !seen.has(key(p.type, p.id)) && nameOf(p.tags ?? {}),
      );
      if (!parents.length) break;
      const next = parents.find((p) => osmKind(p.tags) === 'crag') ?? parents[0]!;
      seen.add(key(next.type, next.id));
      out.push(refOf(next));
      cur = next;
    }
    return out;
  };

  const places: CatalogPlace[] = [];
  const shown = new Set<string>();
  for (const el of byKey.values()) {
    const tags = el.tags ?? {};
    const kind = osmKind(tags);
    const name = nameOf(tags);
    if (!kind || !name || !wanted(el)) continue;
    const parents = chain(el);
    const all = [...parents, ...extraParents.filter((x) => !parents.some((q) => q.id === x.id))];
    // A route mapped as a way often has a route_bottom node with the same name: show it once.
    // Without a crag to tell them apart, the position does (~100 m): "Diedro" is a name of many.
    const pos = el.lat !== undefined && el.lon !== undefined ? { lat: el.lat, lon: el.lon } : el.center;
    const where = all[0]?.id ?? (pos ? `${pos.lat.toFixed(3)},${pos.lon.toFixed(3)}` : '');
    const dedupe = `${kind}|${name.toLowerCase()}|${where}`;
    if (kind === 'route' && shown.has(dedupe)) continue;
    shown.add(dedupe);
    places.push({
      source: 'osm',
      id: key(el.type, el.id),
      kind,
      name,
      ...(pos ? { lat: pos.lat, lon: pos.lon } : {}),
      parents: all,
      ...(kind === 'route' ? { grade: osmGrade(tags) } : {}),
      ...(isBoulder(tags) ? { boulder: true } : {}),
    });
  }
  return places;
}
