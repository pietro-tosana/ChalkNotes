// SPDX-License-Identifier: AGPL-3.0-only
import type { BrowserContext, Page } from '@playwright/test';

/** Opens the editor's tools row (markers, layers, background) if it is closed. */
export async function openTools(page: Page) {
  const toggle = page.getByRole('button', { name: 'Tools', exact: true });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

/**
 * The map's servers are mocked: an empty world (no roads, no relief) that still loads, so the
 * tests see the real map and its pins without calling OpenFreeMap or the terrain tiles.
 */
export async function mockMap(page: Page | BrowserContext, catalog?: { index: unknown; tiles: Record<string, unknown>; routeTiles: Record<string, unknown>; names: unknown }) {
  // On the context: the service worker fetches the map tiles (it caches them for offline use).
  const ctx = 'context' in page ? page.context() : page;
  await ctx.route('https://tiles.openfreemap.org/planet', (route) =>
    route.fulfill({
      json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 },
    }),
  );
  await ctx.route(/tiles\.openfreemap\.org\/(test|natural_earth|fonts)\//, (route) => route.fulfill({ status: 204, body: '' }));
  await ctx.route(/elevation-tiles-prod/, (route) => route.fulfill({ status: 404, body: '' }));
  // The static crag catalog (absent from a local build unless given here).
  await ctx.route(/\/catalog\/.+\.json$/, (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/catalog\//, '').replace(/\.json$/, '');
    const body = !catalog ? undefined : path === 'index' ? catalog.index : path === 'names' ? catalog.names : (catalog.tiles[path] ?? catalog.routeTiles[path.replace('routes/', '')]);
    return body ? route.fulfill({ json: body }) : route.fulfill({ status: 404, body: '' });
  });
}
