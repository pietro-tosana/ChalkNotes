// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CatalogPlace } from './types';

const staticByName = vi.fn<(query: string, max?: number) => Promise<CatalogPlace[] | null>>();
vi.mock('./static', () => ({ staticByName, staticInBox: vi.fn(), staticNear: vi.fn() }));
const { suggestCrags } = await import('./catalog');

const crag = (id: string, name: string, lat: number, lon: number): CatalogPlace => ({ source: 'osm', id, kind: 'crag', name, lat, lon, parents: [] });

describe('suggestCrags', () => {
  afterEach(() => {
    staticByName.mockReset();
    vi.unstubAllGlobals();
  });

  it('asks nothing under three letters', async () => {
    expect(await suggestCrags('ma')).toEqual([]);
    expect(staticByName).not.toHaveBeenCalled();
  });

  it('ranks the catalog names (exact, then starting with, then nearest) and never asks the network', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    staticByName.mockResolvedValue([
      crag('node/1', 'Sasso Massone', 45.9, 10.9),
      crag('node/2', 'Massone Alto', 46.5, 11.5),
      crag('node/3', 'Massone', 45.93, 10.89),
      crag('node/4', 'Massone Basso', 45.94, 10.9),
    ]);
    const found = await suggestCrags('masso', { lat: 45.93, lon: 10.89 }, 3);
    expect(found.map((p) => p.id)).toEqual(['node/3', 'node/4', 'node/2']);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('is empty without a catalog, or when it cannot be read', async () => {
    staticByName.mockResolvedValueOnce(null);
    expect(await suggestCrags('massone')).toEqual([]);
    staticByName.mockRejectedValueOnce(new Error('HTTP 404'));
    expect(await suggestCrags('massone')).toEqual([]);
  });
});
