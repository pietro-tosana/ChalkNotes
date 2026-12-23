// SPDX-License-Identifier: AGPL-3.0-only
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  backoffMs,
  BUILD_ENDPOINTS,
  CELL_MAX_AGE_MS,
  cellFile,
  freshCell,
  JOBS,
  reasonOf,
  regionQuery,
  REGIONS,
  ROUTE_REGIONS,
  routesQuery,
} from '../../scripts/build-catalog';
import { OVERPASS_ENDPOINTS } from './osm';

describe('yearly catalog build', () => {
  it('covers the world once, in cells the public servers accept', () => {
    expect(REGIONS).toHaveLength(32);
    const area = REGIONS.reduce((sum, [w, s, e, n]) => sum + (e - w) * (n - s), 0);
    expect(area).toBe(360 * 180);
    const q = regionQuery([0, 45, 45, 90]);
    expect(q).toContain('(45,0,90,45)');
    expect(q).not.toContain('maxsize');
    expect(q).toContain('[timeout:240]');
    // No regex on the tag value of the first lookups: those scan the whole cell.
    expect(q).toContain('nwr["climbing"="crag"]["name"](45,0,90,45)');
    expect(q).toContain('nwr["sport"="climbing"]');
    expect(q).not.toMatch(/\["(climbing|sport)"~/);
  });

  it('asks the routes apart, in fewer cells, each answer in its own file', () => {
    expect(ROUTE_REGIONS.reduce((sum, [w, s, e, n]) => sum + (e - w) * (n - s), 0)).toBe(360 * 180);
    const q = routesQuery([0, 0, 90, 90]);
    expect(q).toContain('nwr["climbing"="route_bottom"]["name"](0,0,90,90)');
    expect(q).not.toMatch(/\["(climbing|sport)"~/);
    expect(JOBS).toHaveLength(REGIONS.length + ROUTE_REGIONS.length);
    expect(new Set(JOBS.map((j) => j.file)).size).toBe(JOBS.length);
  });

  it('tries a reserve server after the app’s own', () => {
    expect(BUILD_ENDPOINTS.slice(0, OVERPASS_ENDPOINTS.length)).toEqual(OVERPASS_ENDPOINTS);
    expect(BUILD_ENDPOINTS.at(-1)).toMatch(/^https:\/\/maps\.mail\.ru\/osm\/tools\/overpass\/api\/interpreter$/);
  });

  it('waits longer after each refused round, up to 8 minutes', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(backoffMs)).toEqual([30_000, 60_000, 120_000, 240_000, 480_000, 480_000, 480_000]);
  });

  it('picks up the cells a stopped run already fetched, for a week', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cells-'));
    const path = join(dir, cellFile([135, 45, 180, 90]));
    expect(path.endsWith('135_45_180_90.json')).toBe(true);
    expect(freshCell(path)).toBeNull();
    const fetched = '2026-12-18T12:00:00Z';
    const elements = [{ type: 'node', id: 1, lat: 43, lon: 142, tags: { climbing: 'crag', name: 'Kurodake' } }];
    writeFileSync(path, JSON.stringify({ fetched, elements }));
    expect(freshCell(path, Date.parse(fetched) + 1000)).toEqual(elements);
    expect(freshCell(path, Date.parse(fetched) + CELL_MAX_AGE_MS + 1)).toBeNull();
    writeFileSync(path, '{broken');
    expect(freshCell(path)).toBeNull();
  });

  it('keeps the reason of an Overpass error page', () => {
    const page = `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html><html><head><title>OSM3S Response</title></head>
<body><p>The data included in this document is from www.openstreetmap.org.</p>
<p><strong style="color:#FF0000">Error</strong>: runtime error: open64: 0 Success /osm3s_osm_base Dispatcher_Client::request_read_and_idx::timeout. The server is probably too busy to handle your request. </p></body></html>`;
    expect(reasonOf(page)).toMatch(/^Error : runtime error: open64.*too busy to handle your request\.$/);
  });
});
