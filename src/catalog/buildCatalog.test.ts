// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it } from 'vitest';
import { backoffMs, BUILD_ENDPOINTS, reasonOf, regionQuery, REGIONS } from '../../scripts/build-catalog';
import { OVERPASS_ENDPOINTS } from './osm';

describe('weekly catalog build', () => {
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

  it('tries a reserve server after the app’s own', () => {
    expect(BUILD_ENDPOINTS.slice(0, OVERPASS_ENDPOINTS.length)).toEqual(OVERPASS_ENDPOINTS);
    expect(BUILD_ENDPOINTS.at(-1)).toMatch(/^https:\/\/maps\.mail\.ru\/osm\/tools\/overpass\/api\/interpreter$/);
  });

  it('waits longer after each refused round, up to 8 minutes', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(backoffMs)).toEqual([30_000, 60_000, 120_000, 240_000, 480_000, 480_000, 480_000]);
  });

  it('keeps the reason of an Overpass error page', () => {
    const page = `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html><html><head><title>OSM3S Response</title></head>
<body><p>The data included in this document is from www.openstreetmap.org.</p>
<p><strong style="color:#FF0000">Error</strong>: runtime error: open64: 0 Success /osm3s_osm_base Dispatcher_Client::request_read_and_idx::timeout. The server is probably too busy to handle your request. </p></body></html>`;
    expect(reasonOf(page)).toMatch(/^Error : runtime error: open64.*too busy to handle your request\.$/);
  });
});
