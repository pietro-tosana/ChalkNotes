// SPDX-License-Identifier: MPL-2.0
import type { CatalogRef, PlaceKind } from '../model/types';
import { distanceM, fold } from './geo';
import type { CatalogPlace, LatLon } from './types';

/**
 * Our static crag catalog: every named crag and area of OpenStreetMap, rebuilt once a year by
 * GitHub Actions (`scripts/build-catalog.ts`) and served with the app as plain JSON files:
 *
 *   catalog/index.json         format, build date, the list of tiles
 *   catalog/names.json         every name with the tile it is in (search by name)
 *   catalog/<z>/<x>/<y>.json   the places of one map tile (search near a point, the map)
 *
 * Ids are the OSM ones ("node/123"), so `meta.location.refs` stored before still match.
 * Searching here instead of the public Overpass servers is instant, spares a shared volunteer
 * service and works offline for the tiles already seen (the service worker caches them).
 * Routes stay out (too many): they still come from Overpass when a crag is opened.
 */

export const CATALOG_FORMAT = 1;
/** Slippy-map zoom of the tiles: about 600 × 400 km in Europe. */
export const TILE_ZOOM = 6;

type CompactKind = 0 | 1;
/** [id, kind (0 area, 1 crag), name] */
export type CompactRef = [string, CompactKind, string];
/** [id, kind, name, lat, lon, flags (1 = boulder), parents nearest first] */
export type CompactPlace = [string, CompactKind, string, number, number, number, CompactRef[]];

export interface CatalogIndex {
  format: number;
  /** ISO date of the build. */
  built: string;
  count: number;
  tileZoom: number;
  tiles: string[];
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

export function encodePlace(p: CatalogPlace): CompactPlace | null {
  if (p.kind === 'route' || p.lat === undefined || p.lon === undefined) return null;
  return [
    p.id,
    compactKind(p.kind),
    p.name,
    round5(p.lat),
    round5(p.lon),
    p.boulder ? 1 : 0,
    p.parents.filter((r) => r.kind !== 'route').map((r) => [r.id, compactKind(r.kind), r.name]),
  ];
}

export function decodePlace(c: CompactPlace): CatalogPlace {
  const [id, kind, name, lat, lon, flags, parents] = c;
  return {
    source: 'osm',
    id,
    kind: KIND[kind] ?? 'crag',
    name,
    lat,
    lon,
    parents: parents.map(([pid, pk, pname]): CatalogRef => ({ source: 'osm', id: pid, kind: KIND[pk] ?? 'area', name: pname })),
    ...(flags & 1 ? { boulder: true } : {}),
  };
}

/** The whole catalog from the places of a build: one file per tile and the name list. */
export function buildCatalog(places: CatalogPlace[], built: string, attribution: string): BuiltCatalog {
  const byTile = new Map<string, CompactPlace[]>();
  const seen = new Set<string>();
  for (const p of places) {
    const c = encodePlace(p);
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
  return {
    index: { format: CATALOG_FORMAT, built, count: seen.size, tileZoom: TILE_ZOOM, tiles: keys, attribution },
    names: { names },
    tiles,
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

function loadTile(key: string): Promise<CatalogPlace[]> {
  let p = tileLoads.get(key);
  if (!p) {
    p = getJson<{ places: CompactPlace[] }>(`${key}.json`)
      .then((t) => t.places.map(decodePlace))
      .catch((err) => {
        tileLoads.delete(key);
        throw err;
      });
    tileLoads.set(key, p);
  }
  return p;
}

async function places(ix: CatalogIndex, keys: string[]): Promise<CatalogPlace[]> {
  const listed = keys.filter((k) => ix.tiles.includes(k));
  return (await Promise.all(listed.map(loadTile))).flat();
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

/** Crags and areas within `radiusM` of a point, nearest first; null without a catalog. */
export async function staticNear(pos: LatLon, radiusM: number): Promise<CatalogPlace[] | null> {
  const dLat = radiusM / 111_320;
  const dLon = dLat / Math.max(Math.cos((pos.lat * Math.PI) / 180), 0.01);
  const found = await staticInBox([pos.lon - dLon, pos.lat - dLat, pos.lon + dLon, pos.lat + dLat]);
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
