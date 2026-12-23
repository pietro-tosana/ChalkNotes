// SPDX-License-Identifier: AGPL-3.0-only
import type { CatalogRef, CatalogSource, Project, ProjectLocation } from '../model/types';
import { AREA_CHILDREN, CRAGS_NEAR, nearVariables, OPENBETA_ENDPOINT, parseChildren, parseNear, parseSearch, SEARCH_AREAS } from './openbeta';
import { aroundQuery, boxQuery, childrenQuery, nameQuery, nameRegex, nearQuery, osmKind, OVERPASS_ENDPOINTS, parseOverpass, routeNameQuery, type OsmElement } from './osm';
import { staticByName, staticInBox, staticInside, staticNear, staticRoutesNear, type Inside } from './static';
import { distanceM, fold } from './geo';
import { CatalogError, refOf, type CatalogPlace, type LatLon } from './types';

export { distanceM };

/**
 * Search crags, sectors and routes in the open catalogs (OpenStreetMap, OpenBeta) and turn a
 * picked result into project fields. Straight from the app to the public APIs, no backend:
 * [Phase 5] the same calls move behind our shared catalog, and `meta.location` refs map onto it.
 */

export const NEAR_RADIUS_M = 15_000;
const TIMEOUT_MS = 30_000;

export interface SearchResult {
  places: CatalogPlace[];
  /** Sources that did not answer: the others' results are still shown. */
  failed: CatalogSource[];
  /** Why each failed source failed ("HTTP 429", "timeout"…), shown small so it can be reported. */
  reasons: Partial<Record<CatalogSource, string>>;
}

/* ─────────────────────────── Network ─────────────────────────── */

function withTimeout(signal?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  return {
    signal: ctrl.signal,
    done: () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    },
  };
}

/** Overpass, trying the next public server when one is busy (429/504) or unreachable. */
async function overpass(query: string, signal?: AbortSignal): Promise<OsmElement[]> {
  let last = 'unreachable';
  for (const url of OVERPASS_ENDPOINTS) {
    if (signal?.aborted) break;
    const t = withTimeout(signal);
    try {
      // A form body keeps it a "simple" CORS request (no preflight).
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query),
        signal: t.signal,
      });
      if (!res.ok) {
        last = `HTTP ${res.status}`;
        continue;
      }
      const json = (await res.json()) as { elements?: OsmElement[]; remark?: string };
      // A query that runs out of time or memory still answers 200, with a remark and partial data.
      if (json.remark && /error/i.test(json.remark)) {
        last = json.remark.slice(0, 80);
        continue;
      }
      return json.elements ?? [];
    } catch (err) {
      if (signal?.aborted) throw err;
      last = t.signal.aborted ? 'timeout' : errorText(err);
    } finally {
      t.done();
    }
  }
  throw new CatalogError('osm', last);
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 80);

async function openbeta<T>(query: string, variables: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const t = withTimeout(signal);
  try {
    const res = await fetch(OPENBETA_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: t.signal,
    });
    if (!res.ok) throw new CatalogError('openbeta', `HTTP ${res.status}`);
    const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (!json.data) throw new CatalogError('openbeta', (json.errors?.[0]?.message ?? 'no data').slice(0, 80));
    return json.data;
  } catch (err) {
    if (signal?.aborted || err instanceof CatalogError) throw err;
    throw new CatalogError('openbeta', t.signal.aborted ? 'timeout' : errorText(err));
  } finally {
    t.done();
  }
}

async function both(
  osm: () => Promise<CatalogPlace[]>,
  ob: () => Promise<CatalogPlace[]>,
  signal?: AbortSignal,
): Promise<SearchResult> {
  const [a, b] = await Promise.allSettled([osm(), ob()]);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const failed: CatalogSource[] = [];
  const reasons: SearchResult['reasons'] = {};
  (['osm', 'openbeta'] as const).forEach((source, i) => {
    const r = [a, b][i]!;
    if (r.status === 'fulfilled') return;
    failed.push(source);
    reasons[source] = r.reason instanceof Error ? r.reason.message : String(r.reason);
    console.warn(`Catalog search failed (${source})`, r.reason);
  });
  return {
    places: dedupe([...(a.status === 'fulfilled' ? a.value : []), ...(b.status === 'fulfilled' ? b.value : [])]),
    failed,
    reasons,
  };
}

/* ─────────────────────────── Searches ─────────────────────────── */

export const MIN_QUERY = 3;
/** Routes are searched by name only this far from a known position. */
const ROUTES_RADIUS_M = 30_000;

/** The routes whose name contains the text, whatever the accents. */
const matchingRoutes = (routes: CatalogPlace[], query: string) => {
  const q = fold(query);
  return routes.filter((r) => fold(r.name).includes(q));
};

/** Crags, sectors and routes whose name contains the text. Places come before routes. */
export async function searchByName(query: string, near?: LatLon, signal?: AbortSignal): Promise<SearchResult> {
  const re = new RegExp(nameRegex(query), 'iu');
  const named = (el: OsmElement) => re.test(el.tags?.name ?? '');
  const result = await both(
    async () => {
      const crags = await staticByName(query);
      if (!crags) return parseOverpass(await overpass(nameQuery(query, near), signal), named);
      if (!near) return crags;
      // Routes around a known position. A catalog built without them leaves it to Overpass, as a
      // bonus (the crags already answered, so a busy server is not reported).
      const known = await staticRoutesNear(near, ROUTES_RADIUS_M).catch(() => null);
      if (known) return [...crags, ...matchingRoutes(known, query)];
      const routes = await overpass(routeNameQuery(query, near, ROUTES_RADIUS_M), signal)
        .then((els) => parseOverpass(els, (el) => named(el) && osmKind(el.tags) === 'route'))
        .catch(() => []);
      return [...crags, ...routes];
    },
    async () => parseSearch(await openbeta(SEARCH_AREAS, { q: query.trim() }, signal)),
    signal,
  );
  return { ...result, places: rankByName(result.places, query, near) };
}

/**
 * Crags and areas suggested while the climber types: our static catalog only (a local file, so
 * asking at every letter costs nothing and spares the public servers). Empty without a catalog,
 * then the search on submit still asks the live sources.
 */
export async function suggestCrags(query: string, near?: LatLon, max = 6): Promise<CatalogPlace[]> {
  if (query.trim().length < MIN_QUERY) return [];
  const found = await staticByName(query, max * 3).catch(() => null);
  return found ? rankByName(dedupe(found), query, near).slice(0, max) : [];
}

/** Crags and areas within NEAR_RADIUS_M, nearest first. */
export async function searchNear(pos: LatLon, signal?: AbortSignal): Promise<SearchResult> {
  const result = await both(
    async () => (await staticNear(pos, NEAR_RADIUS_M)) ?? parseOverpass(await overpass(nearQuery(pos, NEAR_RADIUS_M), signal)),
    async () => parseNear(await openbeta(CRAGS_NEAR, nearVariables(pos, NEAR_RADIUS_M), signal)),
    signal,
  );
  return { ...result, places: byDistance(result.places, pos) };
}

/** West, south, east, north. */
export type Box = [number, number, number, number];

/**
 * The crags of our static catalog inside a box, for the map as it moves: no request to the
 * public servers. Null without a catalog or when zoomed out too far.
 */
export const cragsInBox = (box: Box): Promise<CatalogPlace[] | null> => staticInBox(box).catch(() => null);

/** "Search this area" on the map: both live catalogs, around the centre of the box. */
export async function searchBox(box: Box, signal?: AbortSignal): Promise<SearchResult> {
  const [w, s, e, n] = box;
  const center = { lat: (s + n) / 2, lon: (w + e) / 2 };
  const radius = Math.min(distanceM(center, { lat: n, lon: e }), 50_000);
  return both(
    async () => parseOverpass(await overpass(boxQuery(box), signal)),
    async () => parseNear(await openbeta(CRAGS_NEAR, nearVariables(center, radius), signal)),
    signal,
  );
}

/** What is inside a place: sectors first, then routes, and the routes of its sectors for the search. */
export async function lookInside(place: CatalogPlace, signal?: AbortSignal): Promise<Inside> {
  const known = await staticInside(place).catch(() => null);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (known && (known.children.length || known.deeper.length)) return { children: known.children.sort(byKind), deeper: known.deeper.sort(byKind) };
  try {
    return { children: await childrenOf(place, signal), deeper: [] };
  } catch (err) {
    // Our catalog knows the crag and has nothing in it: a busy server adds nothing to report.
    if (!known || signal?.aborted) throw err;
    return { children: [], deeper: [] };
  }
}

/** From this many entries an opened place gets a search field. */
export const FILTER_FROM = 6;
const FILTER_MAX = 60;

/** The entries of an opened place whose name contains the text, those in its sectors after its own. */
export function filterInside({ children, deeper }: Inside, text: string): CatalogPlace[] {
  const q = fold(text);
  if (!q) return children;
  return [...children, ...deeper].filter((p) => fold(p.name).includes(q)).slice(0, FILTER_MAX);
}

/**
 * Every route of a linked crag, its sectors included, for the name field of the form. OSM crags are
 * read from our catalog only (the finder already asked Overpass when the crag was opened there).
 */
export async function routesOf(place: CatalogPlace, signal?: AbortSignal): Promise<CatalogPlace[]> {
  const inside = place.source === 'osm' ? await staticInside(place) : await lookInside(place, signal);
  return inside ? [...inside.children, ...inside.deeper].filter((p) => p.kind === 'route').sort(byKind) : [];
}

/** The routes whose name contains the text, those starting with it first; all of them for no text. */
export function matchRoutes(routes: CatalogPlace[], text: string): CatalogPlace[] {
  const q = fold(text);
  if (!q) return routes;
  const found = matchingRoutes(routes, text);
  const starts = (r: CatalogPlace) => fold(r.name).startsWith(q);
  return [...found.filter(starts), ...found.filter((r) => !starts(r))];
}

/** True while a name still says the linked route ("Bimbaluna", "Bimbaluna (left start)"). */
export const namesRoute = (name: string, route: CatalogRef) => fold(name).includes(fold(route.name));

const KIND_ORDER = { area: 0, crag: 0, route: 1 } as const;
const byKind = (a: CatalogPlace, b: CatalogPlace) =>
  KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name, undefined, { numeric: true });

/** What is inside a place, asked to the live catalogs. */
export async function childrenOf(place: CatalogPlace, signal?: AbortSignal): Promise<CatalogPlace[]> {
  const chain = [refOf(place), ...place.parents];
  let kids: CatalogPlace[];
  if (place.source === 'osm') {
    const notSelf = (el: OsmElement) => `${el.type}/${el.id}` !== place.id;
    const q = childrenQuery(place);
    kids = q ? parseOverpass(await overpass(q, signal), notSelf, chain) : [];
    // A crag relation with no members: fall back to what is mapped around it.
    if (!kids.length && place.id.startsWith('relation/') && place.lat !== undefined && place.lon !== undefined) {
      kids = parseOverpass(await overpass(aroundQuery({ lat: place.lat, lon: place.lon }), signal), notSelf, chain);
    }
  } else {
    kids = parseChildren(await openbeta(AREA_CHILDREN, { uuid: place.id }, signal), place);
  }
  return kids.sort(byKind);
}

/* ─────────────────────────── Ranking ─────────────────────────── */

const posOf = (p: CatalogPlace): LatLon | null => (p.lat !== undefined && p.lon !== undefined ? { lat: p.lat, lon: p.lon } : null);

/** The same crag in both catalogs (same kind and name, within 2 km): keep the first (OSM). */
export function dedupe(places: CatalogPlace[]): CatalogPlace[] {
  const out: CatalogPlace[] = [];
  for (const p of places) {
    const pp = posOf(p);
    const twin = out.find((q) => {
      if (q.source === p.source || q.kind !== p.kind || fold(q.name) !== fold(p.name)) return false;
      const qp = posOf(q);
      return !pp || !qp || distanceM(pp, qp) < 2000;
    });
    if (!twin) out.push(p);
  }
  return out;
}

export function rankByName(places: CatalogPlace[], query: string, near?: LatLon): CatalogPlace[] {
  const q = fold(query);
  const score = (p: CatalogPlace) => {
    const n = fold(p.name);
    return (n === q ? 0 : n.startsWith(q) ? 1 : 2) + (p.kind === 'route' ? 3 : 0);
  };
  const dist = (p: CatalogPlace) => {
    const pp = posOf(p);
    return near && pp ? distanceM(near, pp) : Infinity;
  };
  return [...places].sort((a, b) => score(a) - score(b) || dist(a) - dist(b) || a.name.localeCompare(b.name));
}

export function byDistance(places: CatalogPlace[], pos: LatLon): CatalogPlace[] {
  const d = (p: CatalogPlace) => {
    const pp = posOf(p);
    return pp ? distanceM(pos, pp) : Infinity;
  };
  return [...places].sort((a, b) => d(a) - d(b));
}

/* ─────────────────────────── Picking ─────────────────────────── */

export interface PickedFields {
  /** Only when a route was picked. */
  name?: string;
  grade?: string;
  boulder?: boolean;
  area?: string;
  crag?: string;
  sector?: string;
  location: ProjectLocation;
}

/**
 * Fills the project fields from a pick. Catalogs nest differently, so this is a best guess the
 * climber can correct in the form: the places above the route, nearest first, become sector,
 * crag and area when there are three, crag and area when there are two (sector and crag when
 * both are OSM crags). OpenBeta's top level under the country is a region, dropped when deep enough.
 */
export function pickFields(place: CatalogPlace): PickedFields {
  let chain: CatalogRef[] = place.kind === 'route' ? [...place.parents] : [refOf(place), ...place.parents];
  if (place.source === 'openbeta' && chain.length >= 3) chain = chain.slice(0, -1);
  const [c0, c1, c2] = chain;
  const fields: PickedFields = {
    location: {
      refs: [refOf(place), ...place.parents],
      ...(place.lat !== undefined && place.lon !== undefined
        ? { lat: round(place.lat), lon: round(place.lon), coordsFrom: 'catalog' as const }
        : {}),
    },
  };
  if (place.kind === 'route') {
    fields.name = place.name;
    if (place.grade) fields.grade = place.grade;
  }
  if (place.boulder) fields.boulder = true;
  if (c2) Object.assign(fields, { sector: c0!.name, crag: c1!.name, area: c2.name });
  else if (c1 && c0!.kind === 'crag' && c1.kind === 'crag') Object.assign(fields, { sector: c0!.name, crag: c1.name });
  else if (c1) Object.assign(fields, { crag: c0!.name, area: c1.name });
  else if (c0) fields.crag = c0.name;
  return fields;
}

/** ~1 m: more would only be noise. */
const round = (deg: number) => Math.round(deg * 1e5) / 1e5;

/** The position of the phone, saved by hand when the crag is in no catalog. */
export const deviceLocation = ({ lat, lon }: LatLon): ProjectLocation => ({
  refs: [],
  lat: round(lat),
  lon: round(lon),
  coordsFrom: 'device',
});

/** A pin dropped on the map (v15), when the crag is in no catalog. */
export const mapLocation = ({ lat, lon }: LatLon): ProjectLocation => ({
  refs: [],
  lat: round(lat),
  lon: round(lon),
  coordsFrom: 'map',
});

/** The nearest crag or area within `maxM` of a point: a new pin there is offered as that crag. */
export function nearestPlace(places: CatalogPlace[], pos: LatLon, maxM = 300): CatalogPlace | null {
  let best: CatalogPlace | null = null;
  let bestD = maxM;
  for (const p of places) {
    if (p.kind === 'route' || p.lat === undefined || p.lon === undefined) continue;
    const d = distanceM(pos, { lat: p.lat, lon: p.lon });
    if (d <= bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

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

/**
 * Crags already linked on the climber's projects, newest first: offered before any search and
 * usable offline. A route pick gives its crag (the next project is usually another route there).
 */
export function recentPlaces(list: Project[], max = 6): CatalogPlace[] {
  const out: CatalogPlace[] = [];
  const sorted = [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  for (const p of sorted) {
    const crag = cragOf(p.meta.location);
    if (!crag || out.some((o) => o.source === crag.source && o.id === crag.id)) continue;
    out.push(crag);
    if (out.length >= max) break;
  }
  return out;
}

/** "Bimbaluna · Settore A · Massone": the picked record and its parents, for the linked card. */
export const locationLabel = (loc: ProjectLocation) => loc.refs.map((r) => r.name).join(' · ');

export const SOURCE_NAME: Record<CatalogSource, string> = { osm: 'OpenStreetMap', openbeta: 'OpenBeta' };

/** The phone's position, for "Near me". Rejects with the GeolocationPositionError. */
export function currentPosition(): Promise<LatLon> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('No geolocation'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      reject,
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
    );
  });
}

/** "350 m", "4.2 km". */
export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`;
}
