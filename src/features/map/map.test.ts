// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it } from 'vitest';
import { boundsOf, nearestHit, openClimbingUrl, satelliteUrl, theCragSearchUrl, ukcSearchUrl } from './geo';
import { DARK_MAP, LIGHT_MAP, mapStyle } from './mapStyle';

describe('map geometry', () => {
  it('frames one crag with its valley around it', () => {
    const [w, s, e, n] = boundsOf([{ lat: 45.457, lon: 7.3 }])!;
    expect((n - s) * 111.32).toBeCloseTo(6, 5);
    expect(e - w).toBeGreaterThan(n - s); // longitude degrees are shorter away from the equator
    expect(w).toBeLessThan(7.3);
    expect(e).toBeGreaterThan(7.3);
  });

  it('keeps the box of crags far apart', () => {
    expect(boundsOf([
      { lat: 45.457, lon: 7.3 },
      { lat: 49.684, lon: -123.137 },
    ])).toEqual([-123.137, 45.457, 7.3, 49.684]);
    expect(boundsOf([])).toBeNull();
  });

  it('takes the closest pin within reach of a finger', () => {
    const hits = [
      { id: 'a', x: 100, y: 100 },
      { id: 'b', x: 110, y: 104 },
    ];
    expect(nearestHit({ x: 108, y: 103 }, hits)?.id).toBe('b');
    expect(nearestHit({ x: 150, y: 150 }, hits)).toBeNull();
  });
});

describe('links out', () => {
  const pos = { lat: 45.4571234, lon: 7.3001234 };
  it('opens the satellite view of the phone maps app', () => {
    expect(satelliteUrl(pos, true)).toBe('https://maps.apple.com/?ll=45.45712,7.30012&z=17&t=k');
    expect(satelliteUrl(pos, false)).toContain('basemap=satellite');
    expect(satelliteUrl(pos, false)).toContain('center=45.45712,7.30012');
  });

  it('opens OpenClimbing and theCrag on the same place', () => {
    expect(openClimbingUrl(pos)).toBe('https://openclimbing.org/#16/45.45712/7.30012');
    expect(theCragSearchUrl(' Valle Orco ')).toMatch(/thecrag\.com\/.*Valle%20Orco$/);
    expect(ukcSearchUrl('Céüse ')).toBe('https://www.ukclimbing.com/logbook/map/?q=C%C3%A9%C3%BCse');
  });
});

describe('map style', () => {
  it('draws the same layers by day and by night, from the open sources only', () => {
    const light = mapStyle('light');
    const dark = mapStyle('dark');
    expect(light.layers.map((l) => l.id)).toEqual(dark.layers.map((l) => l.id));
    const ids = light.layers.map((l) => l.id);
    for (const id of ['hillshade', 'water', 'path']) expect(ids).toContain(id);
    for (const src of Object.values(light.sources)) {
      const urls = JSON.stringify(src);
      expect(urls).toMatch(/tiles\.openfreemap\.org|s3\.amazonaws\.com\/elevation-tiles-prod/);
    }
    expect(JSON.stringify(light.sources)).toContain('OpenStreetMap');
    expect(light.glyphs).toContain('tiles.openfreemap.org');
  });

  it('keeps the climber’s pins apart from the mapped crags', () => {
    for (const pal of [LIGHT_MAP, DARK_MAP]) {
      expect(pal.mine).not.toBe(pal.crag);
      expect(pal.land).not.toBe(pal.water);
    }
  });
});
