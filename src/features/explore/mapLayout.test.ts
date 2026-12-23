// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newProject } from '../../model/defaults';
import type { ProjectLocation } from '../../model/types';
import type { CatalogPlace } from '../../catalog/types';
import { layoutPins, mapPins, otherCrags, scaleBar } from './mapLayout';

const at = (lat: number, lon: number, cragId?: string, cragName = 'Massone'): ProjectLocation => ({
  refs: cragId ? [{ source: 'osm', id: cragId, kind: 'crag', name: cragName }] : [],
  lat,
  lon,
  coordsFrom: cragId ? 'catalog' : 'device',
});

describe('map pins', () => {
  it('groups projects by catalog crag, or by crag tag within 1 km, and counts the unplaced', () => {
    const list = [
      newProject({ name: 'A', style: 'lead', crag: 'Massone', location: at(45.93, 10.89, 'relation/2') }),
      newProject({ name: 'B', style: 'lead', crag: 'Massone', location: at(45.932, 10.891, 'relation/2') }),
      newProject({ name: 'C', style: 'boulder', crag: 'Bas Cuvier', location: at(48.44, 2.63) }),
      newProject({ name: 'D', style: 'boulder', crag: 'bas cuvier', location: at(48.441, 2.631) }),
      newProject({ name: 'E', style: 'lead', crag: 'Bas Cuvier', location: at(45, 10) }),
      newProject({ name: 'F', style: 'lead', crag: 'Massone' }),
    ];
    const { pins, unplaced } = mapPins(list);
    expect(unplaced).toBe(1);
    expect(pins.map((p) => `${p.label}:${p.projects.length}`)).toEqual(['Massone:2', 'Bas Cuvier:2', 'Bas Cuvier:1']);
    expect(pins[0]!.lat).toBeCloseTo(45.931, 6);
  });

  it('fits the pins inside the box with the margin, north up', () => {
    const { pins } = mapPins([
      newProject({ name: 'A', style: 'lead', crag: 'Nord', location: at(46, 10, 'n') }),
      newProject({ name: 'B', style: 'lead', crag: 'Sud', location: at(45, 10.5, 's') }),
    ]);
    const { pins: placed, scale } = layoutPins(pins, 340, 220, 36);
    for (const p of placed) {
      expect(p.x).toBeGreaterThanOrEqual(36 - 1e-6);
      expect(p.x).toBeLessThanOrEqual(340 - 36 + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(36 - 1e-6);
      expect(p.y).toBeLessThanOrEqual(220 - 36 + 1e-6);
    }
    expect(placed[0]!.y).toBeLessThan(placed[1]!.y); // north is up
    expect(placed[0]!.x).toBeLessThan(placed[1]!.x); // east is right
    expect(scale.label).toMatch(/km$/);
  });

  it('centres a lone pin and keeps a minimum span around it', () => {
    const { pins } = mapPins([newProject({ name: 'A', style: 'lead', crag: 'X', location: at(45, 10, 'x') })]);
    const { pins: placed, scale } = layoutPins(pins, 340, 220, 36, 8);
    expect(placed[0]).toMatchObject({ x: 170, y: 110 });
    expect(scale.label).toBe('2 km');
  });

  it('rounds the scale bar to 1, 2 or 5', () => {
    expect(scaleBar(10, 85)).toEqual({ px: 50, label: '5 km' });
    expect(scaleBar(1000, 85)).toEqual({ px: 50, label: '50 m' });
  });
});

describe('other crags of the catalog', () => {
  const crag = (id: string, name: string, lat: number, lon: number): CatalogPlace => ({ source: 'osm', id, kind: 'crag', name, lat, lon, parents: [] });

  it('leaves out the crags linked by a project and the ones right under a pin', () => {
    const list = [
      newProject({ name: 'A', style: 'lead', crag: 'Massone', location: at(45.93, 10.89, 'relation/2') }),
      newProject({ name: 'B', style: 'boulder', crag: 'Sergent', location: { refs: [], lat: 45.457, lon: 7.3, coordsFrom: 'map' } }),
    ];
    const { pins } = mapPins(list);
    const places = [
      crag('relation/2', 'Massone', 45.95, 10.9), // linked, even if its point is elsewhere
      crag('node/7', 'Sergent', 45.4572, 7.3003), // 30 m from the pin placed by hand
      crag('node/8', 'Caporal', 45.46, 7.33), // 2 km away: a crag of its own
      { source: 'osm', id: 'node/9', kind: 'crag', name: 'No position', parents: [] } as CatalogPlace,
    ];
    expect(otherCrags(places, pins, list).map((p) => p.name)).toEqual(['Caporal']);
  });
});
