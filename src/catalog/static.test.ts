// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it } from 'vitest';
import { mapLocation, nearestPlace } from './catalog';
import { boxQuery, osmKind } from './osm';
import { buildCatalog, decodePlace, encodePlace, matchNames, tileKey, tilesInBox, tileXY, TILE_ZOOM } from './static';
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
