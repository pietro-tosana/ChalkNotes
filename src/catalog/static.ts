// SPDX-License-Identifier: AGPL-3.0-only
import type { CatalogRef, PlaceKind } from '../model/types';
import { distanceM, fold } from './geo';
import type { CatalogPlace, LatLon } from './types';

/**
 * Our static crag catalog: every named crag, area and route of OpenStreetMap, rebuilt once a year by
 * GitHub Actions (`scripts/build-catalog.ts`) and served with the app as plain JSON files:
 *
 *   catalog/index.json                format, build date, the lists of tiles
 *   catalog/names.json                every crag name with the tile it is in (search by name)
 *   catalog/<z>/<x>/<y>.json          the crags of one map tile (search near a point, the map)
 *   catalog/routes/<z>/<x>/<y>.json   the routes of one smaller tile, read only when a crag is opened
 *
 * Ids are the OSM ones ("node/123"), so `meta.location.refs` stored before still match.
 * Searching here instead of the public Overpass servers is instant, spares a shared volunteer
 * service and works offline for the tiles already seen (the service worker caches them).
 * A crag without routes here is still asked to Overpass when it is opened: they may be new.
 */

export const CATALOG_FORMAT = 1;
/** Slippy-map zoom of the tiles: about 600 × 400 km in Europe. */
export const TILE_ZOOM = 6;
/** Routes are more, and wanted one crag at a time: smaller tiles, about 110 km wide in Italy. */
export const ROUTE_TILE_ZOOM = 8;
/** A crag that lists no routes of its own has the ones mapped this close to it. */
export const AROUND_M = 250;

type CompactKind = 0 | 1;
/** [id, kind (0 area, 1 crag), name] */
export type CompactRef = [string, CompactKind, string];
/** [id, kind, name, lat, lon, flags (1 = boulder), parents nearest first, number of routes if any] */
export type CompactPlace = [string, CompactKind, string, number, number, number, CompactRef[], number?];
/** [id, name, grade or '', lat, lon, flags (1 = boulder problem), index in `RouteTile.parents` or -1] */
export type CompactRoute = [string, string, string, number, number, number, number];

export interface RouteTile {
  /** The chains of parents (nearest first), once each: the routes of a sector share theirs. */
  parents: CompactRef[][];
  routes: CompactRoute[];
}

export interface CatalogIndex {
  format: number;
  /** ISO date of the build. */
  built: string;
  count: number;
  tileZoom: number;
  tiles: string[];
  /** The route tiles; missing in a catalog built before routes were in. */
  routes?: { count: number; tileZoom: number; tiles: string[] };
  attribution: string;
}

export interface CatalogNames {
  /** [name, index in `CatalogIndex.tiles`] */
  names: [string, number][];
}

export interface BuiltCatalog {
  index: CatalogIndex;
  names: CatalogNames;
  tiles: Record<string, { places: CompactPlace[] }>;
  routeTiles: Record<string, RouteTile>;
}

const KIND: Record<CompactKind, PlaceKind> = { 0: 'area', 1: 'crag' };
const compactKind = (k: PlaceKind): CompactKind => (k === 'area' ? 0 : 1);
const round5 = (d: number) => Math.round(d * 1e5) / 1e5;

/* ─────────────────────────── Tiles ─────────────────────────── */

export function tileXY(lat: number, lon: number, z = TILE_ZOOM): [number, number] {
  const n = 2 ** z;
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (clampedLat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return [Math.min(n - 1, Math.max(0, x)), Math.min(n - 1, Math.max(0, y))];
}

export const tileKey = (lat: number, lon: number, z = TILE_ZOOM) => {
  const [x, y] = tileXY(lat, lon, z);
  return `${z}/${x}/${y}`;
};

/**
 * The tiles under a box (west, south, east, north), or null when the box covers more than
 * `max` of them (zoomed out too far to list every crag).
 */
export function tilesInBox([w, s, e, n]: [number, number, number, number], max = 16, z = TILE_ZOOM): string[] | null {
  const [x0, y0] = tileXY(n, w, z);
  const [x1, y1] = tileXY(s, Math.min(e, 179.9999), z);
  const count = (x1 - x0 + 1) * (y1 - y0 + 1);
  if (count > max || count < 1) return null;
  const out: string[] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push(`${z}/${x}/${y}`);
  return out;
}

/* ─────────────────────────── Encoding ─────────────────────────── */

const compactRefs = (refs: CatalogRef[]): CompactRef[] =>
  refs.filter((r) => r.kind !== 'route').map((r) => [r.id, compactKind(r.kind), r.name]);
const decodeRefs = (refs: CompactRef[]): CatalogRef[] =>
  refs.map(([id, k, name]) => ({ source: 'osm', id, kind: KIND[k] ?? 'area', name }));

export function encodePlace(p: CatalogPlace): CompactPlace | null {
  if (p.kind === 'route' || p.lat === undefined || p.lon === undefined) return null;
  const compact: CompactPlace = [
    p.id,
    compactKind(p.kind),
    p.name,
    round5(p.lat),
    round5(p.lon),
    p.boulder ? 1 : 0,
    compactRefs(p.parents),
  ];
  if (p.routes) compact.push(p.routes);
  return compact;
}

export function decodePlace(c: CompactPlace): CatalogPlace {
  const [id, kind, name, lat, lon, flags, parents, routes] = c;
  return {
    source: 'osm',
    id,
    kind: KIND[kind] ?? 'crag',
    name,
    lat,
    lon,
    parents: decodeRefs(parents),
    ...(flags & 1 ? { boulder: true } : {}),
    ...(routes ? { routes } : {}),
  };
}

/** The routes of a build, split into tiles. */
export function encodeRoutes(routes: CatalogPlace[]): Record<string, RouteTile> {
  const tiles: Record<string, RouteTile> = {};
  const chains = new Map<string, Map<string, number>>();
  const seen = new Set<string>();
  for (const r of [...routes].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))) {
    if (r.kind !== 'route' || r.lat === undefined || r.lon === undefined || !r.name.trim() || seen.has(r.id)) continue;
    seen.add(r.id);
    const key = tileKey(r.lat, r.lon, ROUTE_TILE_ZOOM);
    const tile = (tiles[key] ??= { parents: [], routes: [] });
    const known = chains.get(key) ?? new Map<string, number>();
    chains.set(key, known);
    const refs = compactRefs(r.parents);
    const chain = refs.map(([id]) => id).join('|');
    let at = refs.length ? known.get(chain) : -1;
    if (at === undefined) {
      at = tile.parents.push(refs) - 1;
      known.set(chain, at);
    }
    tile.routes.push([r.id, r.name, r.grade ?? '', round5(r.lat), round5(r.lon), r.boulder ? 1 : 0, at]);
  }
  return tiles;
}

export const decodeRoutes = (tile: RouteTile): CatalogPlace[] =>
  tile.routes.map(([id, name, grade, lat, lon, flags, at]) => ({
    source: 'osm',
    id,
    kind: 'route',
    name,
    lat,
    lon,
    parents: decodeRefs(tile.parents[at] ?? []),
    ...(grade ? { grade } : {}),
    ...(flags & 1 ? { boulder: true } : {}),
  }));

/** How many routes each place holds: under it at any level, else mapped around it (as `insideOf`). */
export function countRoutes(places: CatalogPlace[], routes: CatalogPlace[]): Map<string, number> {
  const counts = new Map<string, number>();
  const CELL = 0.01;
  const grid = new Map<string, CatalogPlace[]>();
  for (const r of routes) {
    for (const p of r.parents) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
    if (r.lat === undefined || r.lon === undefined) continue;
    const k = `${Math.floor(r.lat / CELL)},${Math.floor(r.lon / CELL)}`;
    const list = grid.get(k);
    if (list) list.push(r);
    else grid.set(k, [r]);
  }
  for (const p of places) {
    if (counts.has(p.id) || p.lat === undefined || p.lon === undefined) continue;
    const at = { lat: p.lat, lon: p.lon };
    const [w, s, e, n] = boxAround(at, AROUND_M);
    let found = 0;
    for (let y = Math.floor(s / CELL); y <= Math.floor(n / CELL); y++) {
      for (let x = Math.floor(w / CELL); x <= Math.floor(e / CELL); x++) {
        for (const r of grid.get(`${y},${x}`) ?? []) if (distanceM(at, { lat: r.lat!, lon: r.lon! }) <= AROUND_M) found++;
      }
    }
    if (found) counts.set(p.id, found);
  }
  return counts;
}

/** The whole catalog from the crags, areas and routes of a build: the tiles and the name list. */
export function buildCatalog(places: CatalogPlace[], built: string, attribution: string): BuiltCatalog {
  const byTile = new Map<string, CompactPlace[]>();
  const seen = new Set<string>();
  const routeTiles = encodeRoutes(places);
  const routes = Object.values(routeTiles).flatMap(decodeRoutes);
  const crags = places.filter((p) => p.kind !== 'route');
  const counts = countRoutes(crags, routes);
  for (const p of crags) {
    const c = encodePlace({ ...p, routes: counts.get(p.id) });
    if (!c || seen.has(c[0]) || !c[2].trim()) continue;
    seen.add(c[0]);
    const key = tileKey(c[3], c[4]);
    const list = byTile.get(key) ?? [];
    list.push(c);
    byTile.set(key, list);
  }
  const keys = [...byTile.keys()].sort();
  const tiles: BuiltCatalog['tiles'] = {};
  const names: [string, number][] = [];
  keys.forEach((key, i) => {
    const list = byTile.get(key)!.sort((a, b) => a[2].localeCompare(b[2]) || a[0].localeCompare(b[0]));
    tiles[key] = { places: list };
    for (const c of list) names.push([c[2], i]);
  });
  names.sort((a, b) => a[0].localeCompare(b[0]));
  const routeIndex = { count: routes.length, tileZoom: ROUTE_TILE_ZOOM, tiles: Object.keys(routeTiles).sort() };
  return {
    index: { format: CATALOG_FORMAT, built, count: seen.size, tileZoom: TILE_ZOOM, tiles: keys, routes: routeIndex, attribution },
    names: { names },
    tiles,
    routeTiles,
  };
}

/** Names containing the text, best first (same name, then starting with it, then inside). */
export function matchNames(names: [string, number][], query: string, max = 40): [string, number][] {
  const q = fold(query);
  if (!q) return [];
  const hits: { e: [string, number]; score: number }[] = [];
  for (const e of names) {
    const n = fold(e[0]);
    const i = n.indexOf(q);
    if (i < 0) continue;
    hits.push({ e, score: n === q ? 0 : i === 0 ? 1 : /\s/.test(n[i - 1] ?? '') ? 2 : 3 });
  }
  return hits
    .sort((a, b) => a.score - b.score || a.e[0].length - b.e[0].length)
    .slice(0, max)
    .map((h) => h.e);
}

/* ─────────────────────────── In the app ─────────────────────────── */

const RETRY_MS = 60_000;
let indexLoad: { at: number; missed: boolean; promise: Promise<CatalogIndex | null> } | null = null;
let namesLoad: Promise<CatalogNames | null> | null = null;
/** Crag and route tiles already read, by path. */
const tileLoads = new Map<string, Promise<CatalogPlace[]>>();

/** Next to the app (the deploy copies the catalog into both the beta and the preview). */
export const catalogUrl = (path: string) => new URL(`catalog/${path}`, document.baseURI).href;

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(catalogUrl(path), { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/**
 * The catalog's index, or null when this build has none (local dev, a fork, offline before the
 * first visit): the searches then go to Overpass as before. A loaded index is kept for the visit;
 * a miss is asked again after a minute.
 */
export function staticIndex(): Promise<CatalogIndex | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  if (indexLoad && (!indexLoad.missed || Date.now() - indexLoad.at < RETRY_MS)) return indexLoad.promise;
  const entry: NonNullable<typeof indexLoad> = { at: Date.now(), missed: false, promise: Promise.resolve(null) };
  entry.promise = getJson<CatalogIndex>('index.json')
    .then((ix) => (ix.format === CATALOG_FORMAT && Array.isArray(ix.tiles) ? ix : null))
    .catch(() => null)
    .then((ix) => {
      entry.missed = !ix;
      return ix;
    });
  indexLoad = entry;
  return entry.promise;
}

function loadTile<T>(path: string, decode: (tile: T) => CatalogPlace[]): Promise<CatalogPlace[]> {
  let p = tileLoads.get(path);
  if (!p) {
    p = getJson<T>(`${path}.json`)
      .then(decode)
      .catch((err) => {
        tileLoads.delete(path);
        throw err;
      });
    tileLoads.set(path, p);
  }
  return p;
}

async function places(ix: CatalogIndex, keys: string[]): Promise<CatalogPlace[]> {
  const listed = keys.filter((k) => ix.tiles.includes(k));
  return (await Promise.all(listed.map((k) => loadTile<{ places: CompactPlace[] }>(k, (tile) => tile.places.map(decodePlace))))).flat();
}

/** The routes inside a box; null without a catalog, with one from before routes, or when too big. */
async function routesInBox(box: [number, number, number, number]): Promise<CatalogPlace[] | null> {
  const ix = await staticIndex();
  if (!ix?.routes) return null;
  const { tileZoom, tiles } = ix.routes;
  const keys = tilesInBox(box, 16, tileZoom)?.filter((k) => tiles.includes(k));
  if (!keys) return null;
  return (await Promise.all(keys.map((k) => loadTile<RouteTile>(`routes/${k}`, decodeRoutes)))).flat().filter((p) => inBox(p, box));
}

const inBox = (p: CatalogPlace, [w, s, e, n]: [number, number, number, number]) =>
  p.lat !== undefined && p.lon !== undefined && p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e;

/** Crags and areas inside the box; null without a catalog or when the box is too big. */
export async function staticInBox(box: [number, number, number, number]): Promise<CatalogPlace[] | null> {
  const ix = await staticIndex();
  const keys = ix && tilesInBox(box);
  if (!ix || !keys) return null;
  return (await places(ix, keys)).filter((p) => inBox(p, box));
}

/** West, south, east, north of a circle around a point. */
function boxAround(pos: LatLon, radiusM: number): [number, number, number, number] {
  const dLat = radiusM / 111_320;
  const dLon = dLat / Math.max(Math.cos((pos.lat * Math.PI) / 180), 0.01);
  return [pos.lon - dLon, pos.lat - dLat, pos.lon + dLon, pos.lat + dLat];
}

/** Routes within `radiusM` of a point; null without routes in the catalog. */
export async function staticRoutesNear(pos: LatLon, radiusM: number): Promise<CatalogPlace[] | null> {
  const found = await routesInBox(boxAround(pos, radiusM));
  return found?.filter((r) => distanceM(pos, { lat: r.lat!, lon: r.lon! }) <= radiusM) ?? null;
}

/** Crags and areas within `radiusM` of a point, nearest first; null without a catalog. */
export async function staticNear(pos: LatLon, radiusM: number): Promise<CatalogPlace[] | null> {
  const found = await staticInBox(boxAround(pos, radiusM));
  if (!found) return null;
  const d = (p: CatalogPlace) => distanceM(pos, { lat: p.lat!, lon: p.lon! });
  return found.filter((p) => d(p) <= radiusM).sort((a, b) => d(a) - d(b));
}

/** Crags and areas whose name contains the text; null without a catalog. */
export async function staticByName(query: string, max = 30): Promise<CatalogPlace[] | null> {
  const ix = await staticIndex();
  if (!ix) return null;
  namesLoad ??= getJson<CatalogNames>('names.json').catch(() => {
    namesLoad = null;
    return null;
  });
  const names = await namesLoad;
  if (!names) return null;
  const hits = matchNames(names.names, query, max);
  const keys = [...new Set(hits.map(([, i]) => ix.tiles[i]).filter((k): k is string => !!k))];
  const wanted = new Set(hits.map(([n]) => n));
  return (await places(ix, keys)).filter((p) => wanted.has(p.name));
}

/** How far from its centre a place is looked into: the widest area in OSM (Frankenjura) is 55 km. */
const AREA_RADIUS_M = 60_000;
const CRAG_RADIUS_M = 5_000;

export interface Inside {
  /** What is directly in the place: sectors and routes. */
  children: CatalogPlace[];
  /** The routes further down, in its sectors: found by the search, not listed. */
  deeper: CatalogPlace[];
}

/**
 * What a place holds, from the pieces around it: the members of its relation, or what is mapped
 * within `AROUND_M` when it lists none (the same rule as the live lookup in osm.ts).
 */
export function insideOf(place: CatalogPlace, around: CatalogPlace[]): Inside {
  const others = around.filter((p) => p.id !== place.id);
  const children = others.filter((p) => p.parents[0]?.id === place.id);
  const deeper = others.filter((p) => p.kind === 'route' && p.parents.findIndex((r) => r.id === place.id) > 0);
  if (children.length || deeper.length || place.lat === undefined || place.lon === undefined) return { children, deeper };
  const at = { lat: place.lat, lon: place.lon };
  const chain: CatalogRef[] = [{ source: place.source, id: place.id, kind: place.kind, name: place.name }, ...place.parents];
  return {
    children: others
      .filter((p) => !chain.some((r) => r.id === p.id) && distanceM(at, { lat: p.lat!, lon: p.lon! }) <= AROUND_M)
      .map((p) => ({ ...p, parents: [...p.parents, ...chain.filter((r) => !p.parents.some((q) => q.id === r.id))] })),
    deeper: [],
  };
}

/** What an OSM place holds; null when our catalog cannot tell (no routes in it, no position). */
export async function staticInside(place: CatalogPlace): Promise<Inside | null> {
  if (place.source !== 'osm' || place.lat === undefined || place.lon === undefined) return null;
  const box = boxAround({ lat: place.lat, lon: place.lon }, place.kind === 'area' ? AREA_RADIUS_M : CRAG_RADIUS_M);
  const [crags, routes] = await Promise.all([staticInBox(box), routesInBox(box)]);
  // The crag's own record: a project linked to a route only knows the position of that route.
  return crags && routes && insideOf(crags.find((c) => c.id === place.id) ?? place, [...crags, ...routes]);
}
