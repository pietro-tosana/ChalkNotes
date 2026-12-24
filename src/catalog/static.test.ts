// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { filterInside, mapLocation, nearestPlace } from './catalog';
import { boxQuery, osmKind } from './osm';
import {
  buildCatalog,
  decodePlace,
  decodeRoutes,
  encodePlace,
  insideOf,
  matchNames,
  ROUTE_TILE_ZOOM,
  tileKey,
  tilesInBox,
  tileXY,
  TILE_ZOOM,
} from './static';
import type { CatalogPlace } from './types';

const place = (id: string, name: string, lat: number, lon: number, extra: Partial<CatalogPlace> = {}): CatalogPlace => ({
  source: 'osm',
  id,
  kind: 'crag',
  name,
  lat,
  lon,
  parents: [],
  ...extra,
});

const ARCO = place('relation/1', 'Arco', 45.92, 10.88, { kind: 'area' });
const MASSONE = place('relation/2', 'Massone', 45.93, 10.89, {
  parents: [{ source: 'osm', id: 'relation/1', kind: 'area', name: 'Arco' }],
});
const SERGENT = place('node/7', 'Sergent', 45.457, 7.3, { boulder: true });
const SIURANA = place('way/9', 'Siurana', 41.257, 0.934);

describe('static catalog tiles', () => {
  it('finds the web-mercator tile of a point', () => {
    expect(tileXY(0, 0, 1)).toEqual([1, 1]);
    expect(tileXY(45.92, 10.88, 6)).toEqual([33, 22]);
    expect(tileKey(45.92, 10.88)).toBe(`${TILE_ZOOM}/33/22`);
    // Clamped at the poles and the antimeridian.
    expect(tileXY(89.9, 180, 6)).toEqual([63, 0]);
  });

  it('lists the tiles under a box, or none when zoomed out too far', () => {
    expect(tilesInBox([10.8, 45.9, 10.9, 46.0])).toEqual(['6/33/22']);
    expect(tilesInBox([0.5, 41, 11, 46])).toEqual(['6/32/22', '6/32/23', '6/33/22', '6/33/23']);
    expect(tilesInBox([-10, 35, 30, 60])).toBeNull();
  });
});

describe('static catalog files', () => {
  it('keeps a place through the compact form', () => {
    for (const p of [ARCO, MASSONE, SERGENT]) expect(decodePlace(encodePlace(p)!)).toEqual(p);
    expect(encodePlace({ ...SERGENT, kind: 'route' })).toBeNull();
    expect(encodePlace({ ...SERGENT, lat: undefined })).toBeNull();
  });

  it('splits places into tiles and a sorted name list, without duplicates or nameless ones', () => {
    const built = buildCatalog([SIURANA, MASSONE, ARCO, ARCO, SERGENT, place('node/1', ' ', 1, 1)], '2026-12-14', '© OpenStreetMap contributors');
    expect(built.index.count).toBe(4);
    expect(built.index.tiles).toEqual(Object.keys(built.tiles).sort());
    expect(built.tiles[tileKey(45.92, 10.88)]!.places.map((c) => c[2])).toEqual(['Arco', 'Massone', 'Sergent']);
    expect(built.names.names.map(([n]) => n)).toEqual(['Arco', 'Massone', 'Sergent', 'Siurana']);
    const [, tile] = built.names.names.find(([n]) => n === 'Siurana')!;
    expect(built.index.tiles[tile]).toBe(tileKey(SIURANA.lat!, SIURANA.lon!));
  });

  it('matches names without accents, exact names first', () => {
    const names: [string, number][] = [
      ['Sergent', 0],
      ['Settore Sergente', 1],
      ['Il Sergent', 2],
      ['Céüse', 3],
    ];
    expect(matchNames(names, 'sergent').map(([n]) => n)).toEqual(['Sergent', 'Il Sergent', 'Settore Sergente']);
    expect(matchNames(names, 'ceuse').map(([n]) => n)).toEqual(['Céüse']);
    expect(matchNames(names, '  ')).toEqual([]);
  });
});

describe('OSM climbing cliffs', () => {
  it('reads a cliff tagged sport=climbing as a crag', () => {
    expect(osmKind({ sport: 'climbing', natural: 'cliff', name: 'X' })).toBe('crag');
    expect(osmKind({ sport: 'swimming;climbing', natural: 'bare_rock' })).toBe('crag');
    expect(osmKind({ natural: 'cliff' })).toBeNull();
    expect(osmKind({ sport: 'climbing', climbing: 'route_bottom', natural: 'cliff' })).toBe('route');
  });

  it('asks Overpass for crags in a box, south-west first', () => {
    const q = boxQuery([7.1, 45.2, 7.5, 45.6]);
    expect(q).toContain('(45.20000,7.10000,45.60000,7.50000)');
    expect(q).toContain('["natural"~');
  });
});

describe('a pin on the map', () => {
  it('is offered as the mapped crag under it', () => {
    const pin = { lat: 45.4572, lon: 7.3012 };
    expect(nearestPlace([ARCO, SERGENT, { ...SERGENT, id: 'r', kind: 'route' }], pin)?.id).toBe('node/7');
    expect(nearestPlace([ARCO, SERGENT], { lat: 45.47, lon: 7.3 })).toBeNull();
  });

  it('is saved as a position from the map', () => {
    expect(mapLocation({ lat: 45.4571234567, lon: 7.30012345 })).toEqual({ refs: [], lat: 45.45712, lon: 7.30012, coordsFrom: 'map' });
  });
});

describe('routes in the static catalog', () => {
  const ref = (p: CatalogPlace) => ({ source: p.source, id: p.id, kind: p.kind, name: p.name });
  const SECTOR = place('relation/3', 'Settore A', 45.931, 10.891, { parents: [ref(MASSONE), ref(ARCO)] });
  const route = (id: string, name: string, lat: number, lon: number, extra: Partial<CatalogPlace> = {}) =>
    place(id, name, lat, lon, { kind: 'route', ...extra });
  const BIMBALUNA = route('node/10', 'Bimbaluna', 45.9311, 10.8912, { grade: '7b+', parents: [ref(SECTOR), ref(MASSONE), ref(ARCO)] });
  const SPIGOLO = route('node/11', 'Spigolo', 45.9312, 10.8913, { grade: '6a', parents: [ref(MASSONE), ref(ARCO)] });
  // Il Sergent is a lone node: its problems are only mapped close to it.
  const KOSTERLITZ = route('node/12', 'Kosterlitz', 45.4571, 7.3001, { grade: '6B', boulder: true });
  const FAR = route('node/13', 'Lontana', 45.47, 7.3);
  const ALL = [ARCO, MASSONE, SECTOR, SERGENT, BIMBALUNA, SPIGOLO, KOSTERLITZ, FAR];
  const built = buildCatalog(ALL, '2026-12-22', '© OpenStreetMap contributors');

  it('keeps them apart from the crags, in smaller tiles, and through the compact form', () => {
    expect(built.index.count).toBe(4);
    expect(built.index.routes).toEqual({ count: 4, tileZoom: ROUTE_TILE_ZOOM, tiles: Object.keys(built.routeTiles).sort() });
    expect(built.names.names.map(([n]) => n)).not.toContain('Bimbaluna');
    const tile = built.routeTiles[tileKey(45.9311, 10.8912, ROUTE_TILE_ZOOM)]!;
    expect(tile.parents).toHaveLength(2);
    expect(decodeRoutes(tile)).toEqual([BIMBALUNA, SPIGOLO]);
  });

  it('counts the routes of each place, at any level or around it', () => {
    const routesOf = (p: CatalogPlace) => built.tiles[tileKey(p.lat!, p.lon!)]!.places.map(decodePlace).find((q) => q.id === p.id)?.routes;
    expect([ARCO, MASSONE, SECTOR, SERGENT].map(routesOf)).toEqual([2, 2, 1, 1]);
    // A crag without routes keeps the shape older versions of the app read.
    expect(encodePlace(SIURANA)).toHaveLength(7);
  });

  it('opens a relation on its members, with the routes of its sectors for the search', () => {
    const names = (list: CatalogPlace[]) => list.map((p) => p.name);
    const massone = insideOf(MASSONE, ALL);
    expect(names(massone.children)).toEqual(['Settore A', 'Spigolo']);
    expect(names(massone.deeper)).toEqual(['Bimbaluna']);
    expect(names(filterInside(massone, 'BIMBA'))).toEqual(['Bimbaluna']);
    expect(names(filterInside(massone, ' '))).toEqual(['Settore A', 'Spigolo']);
    expect(names(insideOf(ARCO, ALL).children)).toEqual(['Massone']);
  });

  it('opens a lone crag on what is mapped around it', () => {
    const { children } = insideOf(SERGENT, ALL);
    expect(children).toEqual([{ ...KOSTERLITZ, parents: [ref(SERGENT)] }]);
  });
});
