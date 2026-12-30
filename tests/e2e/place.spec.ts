// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test, type Page } from '@playwright/test';
import { buildCatalog } from '../../src/catalog/static';
import type { CatalogPlace } from '../../src/catalog/types';
import { mockMap } from './helpers';

/* The catalogs are mocked: the tests never call the real Overpass and OpenBeta servers. */

const ARCO = { type: 'relation', id: 1, center: { lat: 45.92, lon: 10.88 }, tags: { climbing: 'area', name: 'Arco' }, members: [{ type: 'relation', ref: 2 }] };
const MASSONE = {
  type: 'relation',
  id: 2,
  center: { lat: 45.93, lon: 10.89 },
  tags: { climbing: 'area', name: 'Massone' },
  members: [{ type: 'relation', ref: 3 }],
};
const SECTOR = {
  type: 'relation',
  id: 3,
  center: { lat: 45.931, lon: 10.891 },
  tags: { climbing: 'crag', name: 'Settore A' },
  members: [
    { type: 'node', ref: 10 },
    { type: 'node', ref: 11 },
  ],
};
const ROUTE = { type: 'node', id: 10, lat: 45.9311, lon: 10.8912, tags: { climbing: 'route_bottom', name: 'Bimbaluna', 'climbing:grade:french': '7b+' } };
const OTHER = { type: 'node', id: 11, lat: 45.9312, lon: 10.8913, tags: { climbing: 'route_bottom', name: 'Spigolo', 'climbing:grade:french': '6a' } };

async function mockCatalogs(page: Page) {
  await page.route(/overpass/, async (route) => {
    const q = decodeURIComponent((route.request().postData() ?? '').replace(/^data=/, ''));
    let elements: unknown[] = [];
    if (q.includes('"name"~"massone"')) elements = [MASSONE, ARCO];
    else if (q.includes('around:15000')) elements = [MASSONE, SECTOR, ARCO];
    else if (q.includes('rel(2)')) elements = [SECTOR];
    else if (q.includes('rel(3)')) elements = [ROUTE, OTHER];
    await route.fulfill({ json: { elements } });
  });
  // OpenBeta is down: the OSM results must still show.
  await page.route(/openbeta/, (route) => route.fulfill({ status: 503, body: 'down' }));
  await mockMap(page);
}

test('find a route by name, crag › sector › route, and keep the link', async ({ page }) => {
  await mockCatalogs(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Find crag or route' }).click();

  await dialog.getByLabel('Crag, sector or route').fill('massone');
  await dialog.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('OpenBeta did not answer');
  const results = dialog.getByRole('list', { name: 'Results' });
  await expect(results.getByRole('listitem')).toHaveCount(1);

  await results.getByRole('button', { name: 'Open Massone' }).click();
  await dialog.getByRole('button', { name: 'Open Settore A' }).click();
  await dialog.getByRole('button', { name: /Bimbaluna/ }).click();

  // Back on the form, filled.
  await expect(dialog.getByLabel('Route / boulder name')).toHaveValue('Bimbaluna');
  await expect(dialog.getByRole('radio', { name: 'Lead' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByLabel('Grade')).toHaveValue('7b+');
  await expect(dialog.getByLabel('Area', { exact: true })).toHaveValue('Arco');
  await expect(dialog.getByLabel('Crag', { exact: true })).toHaveValue('Massone');
  await expect(dialog.getByLabel('Sector (optional)')).toHaveValue('Settore A');
  await expect(dialog.getByTestId('place-link')).toContainText('Bimbaluna · Settore A · Massone · Arco');
  await expect(dialog.getByTestId('place-link')).toContainText('From OpenStreetMap');
  await dialog.getByRole('button', { name: 'Create and open' }).click();
  await expect(page.getByRole('heading', { name: 'Bimbaluna' })).toBeVisible();

  // The link is stored: editing shows it, and the crag is offered for the next project.
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' }).click();
  await page.getByRole('button', { name: 'More actions for Bimbaluna' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit details' }).click();
  await expect(page.getByRole('dialog').getByTestId('place-link')).toContainText('Bimbaluna · Settore A');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  // Explore: the project is a pin on the real map, in the middle of the view; it opens the crag's projects.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Explore' }).click();
  await page.getByRole('radio', { name: 'Mine' }).click();
  const map = page.getByTestId('project-map').locator('.maplibregl-canvas');
  await expect(map).toBeVisible();
  await expect(page.getByTestId('project-map').locator('.chalk-map')).toHaveAttribute('data-ready', 'true');
  // The pin is drawn once its data reaches the map's worker: tap again until it answers.
  await expect(async () => {
    await map.click();
    await expect(page.getByRole('list', { name: 'My projects' }).getByText('Bimbaluna')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });

  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /New project/ }).click();
  await dialog.getByRole('button', { name: 'Find crag or route' }).click();
  const recent = dialog.getByRole('list', { name: 'Your crags' });
  await recent.getByRole('button', { name: 'Open Settore A' }).click();
  await dialog.getByRole('button', { name: /Spigolo/ }).click();
  await expect(dialog.getByLabel('Route / boulder name')).toHaveValue('Spigolo');
  await expect(dialog.getByLabel('Grade')).toHaveValue('6a');
});

test('near me: pick a crag and type the missing route by hand', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 45.93, longitude: 10.89 });
  await mockCatalogs(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Near me' }).click();

  const nearby = dialog.getByRole('list', { name: 'Crags near you' });
  await expect(nearby.getByRole('listitem')).toHaveCount(3);
  await expect(nearby.getByRole('listitem').first()).toContainText('Massone');
  await nearby.getByRole('button', { name: 'Open Massone' }).click();
  await dialog.getByRole('button', { name: 'Use this place' }).click();

  await expect(dialog.getByLabel('Route / boulder name')).toHaveValue('');
  await expect(dialog.getByLabel('Crag', { exact: true })).toHaveValue('Massone');
  await expect(dialog.getByLabel('Area', { exact: true })).toHaveValue('Arco');
  await dialog.getByLabel('Route / boulder name').fill('Nuova via');
  await expect(dialog.getByTestId('place-link')).toContainText('Massone · Arco');

  // Removing the link keeps the typed fields.
  await dialog.getByRole('button', { name: 'Remove link' }).click();
  await expect(dialog.getByTestId('place-link')).toHaveCount(0);
  await expect(dialog.getByLabel('Crag', { exact: true })).toHaveValue('Massone');

  // Nothing in the catalog: save the phone position instead.
  await dialog.getByRole('button', { name: 'Near me' }).click();
  await dialog.getByRole('button', { name: 'Not listed: save my position' }).click();
  await expect(dialog.getByTestId('place-link')).toContainText('Crag position saved');
  await expect(dialog.getByTestId('place-link')).toContainText('45.9300, 10.8900');
});

test('on the map: a pin on a mapped crag is offered as that crag, elsewhere it stays a pin', async ({ page, context }) => {
  // The static catalog holds one crag, Sergent; the phone stands 30 m from it.
  const sergent: CatalogPlace = { source: 'osm', id: 'node/7', kind: 'crag', name: 'Sergent', lat: 45.457, lon: 7.3, boulder: true, parents: [] };
  const catalog = buildCatalog([sergent], '2026-12-14T03:23:00Z', '© OpenStreetMap contributors');
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 45.4572, longitude: 7.3002 });
  await mockCatalogs(page);
  await mockMap(page, catalog);
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Route / boulder name').fill('Il Sergente');
  await dialog.getByRole('button', { name: 'On the map' }).click();

  const picker = dialog.getByTestId('place-map');
  await expect(picker.locator('.chalk-map')).toHaveAttribute('data-ready', 'true');
  await expect(picker).toContainText('Zoom in to see the mapped crags.');
  // + and − zoom with one thumb: in to the crags' zoom, then out again.
  await expect(async () => {
    await picker.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(picker).not.toContainText('Zoom in to see the mapped crags.', { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await expect(async () => {
    await picker.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await expect(picker).toContainText('Zoom in to see the mapped crags.', { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await picker.getByRole('button', { name: 'My position' }).click();
  // The catalog follows the map: Sergent is a dot once the view is on the valley.
  await expect(picker).toHaveAttribute('data-crags', '1');
  await picker.getByRole('button', { name: 'Place here' }).click();
  await expect(picker).toContainText('Is it Sergent?');
  await picker.getByRole('button', { name: 'Yes, use Sergent' }).click();

  await expect(dialog.getByLabel('Route / boulder name')).toHaveValue('Il Sergente');
  await expect(dialog.getByLabel('Crag', { exact: true })).toHaveValue('Sergent');
  await expect(dialog.getByTestId('place-link')).toContainText('Sergent');
  await expect(dialog.getByTestId('place-link')).toContainText('From OpenStreetMap');

  // The same spot, but the climber says it is another crag: the pin is kept as it is.
  await dialog.getByRole('button', { name: 'Remove link' }).click();
  await dialog.getByRole('button', { name: 'On the map' }).click();
  await expect(picker.locator('.chalk-map')).toHaveAttribute('data-ready', 'true');
  await picker.getByRole('button', { name: 'My position' }).click();
  await expect(picker).toHaveAttribute('data-crags', '1');
  await picker.getByRole('button', { name: 'Place here' }).click();
  await picker.getByRole('button', { name: 'No, keep my pin' }).click();
  await expect(dialog.getByTestId('place-link')).toContainText('Placed on the map');
  await expect(dialog.getByTestId('place-link')).toContainText('45.457');
  await dialog.getByRole('button', { name: 'Create and open' }).click();
  await expect(page.getByRole('heading', { name: 'Il Sergente' })).toBeVisible();
});

test('typing a name suggests the crags of the catalog, and a crag on the Explore map starts a project there', async ({ page, context }) => {
  const area: CatalogPlace = { source: 'osm', id: 'relation/5', kind: 'area', name: 'Valle Orco', lat: 45.45, lon: 7.3, parents: [] };
  const valle = { source: 'osm' as const, id: 'relation/5', kind: 'area' as const, name: 'Valle Orco' };
  const sergent: CatalogPlace = { source: 'osm', id: 'node/7', kind: 'crag', name: 'Sergent', lat: 45.457, lon: 7.3, boulder: true, parents: [valle] };
  const caporal: CatalogPlace = { source: 'osm', id: 'node/8', kind: 'crag', name: 'Caporal', lat: 45.46, lon: 7.33, parents: [valle] };
  const catalog = buildCatalog([area, sergent, caporal], '2026-12-14T03:23:00Z', '© OpenStreetMap contributors');
  let overpassCalls = 0;
  await page.route(/overpass/, (route) => {
    overpassCalls++;
    return route.fulfill({ json: { elements: [] } });
  });
  await page.route(/openbeta/, (route) => route.fulfill({ status: 503, body: 'down' }));
  await mockMap(page, catalog);
  await page.goto('/');

  // Suggestions come from the catalog file as the name is typed, before any search.
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Find crag or route' }).click();
  await dialog.getByLabel('Crag, sector or route').pressSequentially('serg');
  const suggested = dialog.getByRole('list', { name: 'Suggested crags' });
  await expect(suggested.getByRole('listitem')).toHaveCount(1);
  await expect(suggested).toContainText('Valle Orco');
  expect(overpassCalls).toBe(0);
  await suggested.getByRole('button', { name: 'Open Sergent' }).click();
  await dialog.getByRole('button', { name: 'Use this place' }).click();
  await expect(dialog.getByLabel('Crag', { exact: true })).toHaveValue('Sergent');
  await expect(dialog.getByLabel('Area', { exact: true })).toHaveValue('Valle Orco');
  await dialog.getByRole('button', { name: 'Close' }).click();

  // Explore: zoomed in, the catalog's crags are green dots; one opens a card to start a project there.
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 45.46, longitude: 7.33 });
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Explore' }).click();
  await page.getByRole('radio', { name: 'Mine' }).click();
  const box = page.getByTestId('project-map');
  await expect(box.locator('.chalk-map')).toHaveAttribute('data-ready', 'true');
  await box.getByRole('button', { name: 'Go to my position' }).click();
  await expect(box).toHaveAttribute('data-crags', '3');
  const map = box.locator('.maplibregl-canvas');
  await expect(async () => {
    await map.click();
    await expect(box.getByRole('group', { name: 'Caporal' })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await box.getByRole('button', { name: 'New project here' }).click();
  await expect(dialog.getByTestId('place-link')).toContainText('Caporal · Valle Orco');
  await expect(dialog.getByLabel('Crag', { exact: true })).toHaveValue('Caporal');
  await dialog.getByLabel('Route / boulder name').fill('Fessura');
  await dialog.getByRole('button', { name: 'Create and open' }).click();
  await expect(page.getByRole('heading', { name: 'Fessura' })).toBeVisible();

  // Back on Explore, Caporal is now a rust pin of its own: no green dot under it.
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Explore' }).click();
  await page.getByRole('radio', { name: 'Mine' }).click();
  await expect(box).toHaveAttribute('data-pins', '1');
  await expect(box.locator('.chalk-map')).toHaveAttribute('data-ready', 'true');
  await box.getByRole('button', { name: 'Go to my position' }).click();
  await expect(box).toHaveAttribute('data-crags', '2');
});

/** Valle Orco › Sergent › six routes, all in the static catalog. */
function orcoCatalog() {
  const orco = { source: 'osm' as const, id: 'relation/5', kind: 'area' as const, name: 'Valle Orco' };
  const wall = { source: 'osm' as const, id: 'relation/6', kind: 'crag' as const, name: 'Sergent' };
  const place = (p: Partial<CatalogPlace> & Pick<CatalogPlace, 'id' | 'kind' | 'name' | 'parents'>): CatalogPlace => ({ source: 'osm', lat: 45.457, lon: 7.3, ...p });
  const routes = ['Nicchia delle torture', 'Fessura della disperazione', 'Incastromania', 'Cochise', 'Locatelli', 'Il Diedro del Mistero'].map((name, i) =>
    place({ id: `node/${20 + i}`, kind: 'route', name, grade: '6b', parents: [wall, orco] }),
  );
  return buildCatalog(
    [place({ ...orco, parents: [] }), place({ ...wall, parents: [orco] }), ...routes],
    '2026-12-22',
    '© OpenStreetMap contributors',
  );
}

test('an opened crag lists the routes of the catalog, with a search that reaches its sectors', async ({ page }) => {
  const catalog = orcoCatalog();
  let overpassCalls = 0;
  await page.route(/overpass/, (route) => {
    overpassCalls++;
    return route.fulfill({ status: 504, body: 'busy' });
  });
  await page.route(/openbeta/, (route) => route.fulfill({ status: 503, body: 'down' }));
  await mockMap(page, catalog);
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Find crag or route' }).click();
  await dialog.getByLabel('Crag, sector or route').fill('orco');
  await dialog.getByRole('list', { name: 'Suggested crags' }).getByRole('button', { name: 'Open Valle Orco' }).click();

  // The valley holds one sector; the search also finds the routes in it.
  const inside = dialog.getByRole('list', { name: 'Valle Orco' });
  await expect(inside.getByRole('listitem')).toHaveCount(1);
  await expect(inside).toContainText('6 routes');
  await dialog.getByLabel('Search in Valle Orco').fill('DISPER');
  await expect(inside.getByRole('listitem')).toHaveCount(1);
  await expect(inside).toContainText('Sergent');
  await dialog.getByLabel('Search in Valle Orco').fill('zzz');
  await expect(dialog).toContainText('Nothing found with this name.');

  // In the sector the search starts empty again.
  await dialog.getByLabel('Search in Valle Orco').fill('');
  await inside.getByRole('button', { name: 'Open Sergent' }).click();
  await expect(dialog.getByRole('list', { name: 'Sergent' }).getByRole('listitem')).toHaveCount(6);
  await dialog.getByLabel('Search in Sergent').fill('cochi');
  await dialog.getByRole('button', { name: /Cochise/ }).click();
  await expect(dialog.getByLabel('Route / boulder name')).toHaveValue('Cochise');
  await expect(dialog.getByLabel('Grade')).toHaveValue('6b');
  await expect(dialog.getByTestId('place-link')).toContainText('Cochise · Sergent · Valle Orco');
  expect(overpassCalls).toBe(0);
});

test('the name field offers the routes of the linked crag, and a missing one is typed by hand', async ({ page }) => {
  await page.route(/overpass|openbeta/, (route) => route.fulfill({ status: 503, body: 'down' }));
  await mockMap(page, orcoCatalog());
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Find crag or route' }).click();
  await dialog.getByLabel('Crag, sector or route').fill('orco');
  await dialog.getByRole('list', { name: 'Suggested crags' }).getByRole('button', { name: 'Open Valle Orco' }).click();
  await dialog.getByRole('button', { name: 'Use this place' }).click();

  // Every route of the valley before a letter is typed, then the matching ones.
  const name = dialog.getByLabel('Route / boulder name');
  const options = dialog.getByRole('list', { name: 'Routes in Valle Orco' });
  await expect(name).toHaveValue('');
  await expect(options.getByRole('listitem')).toHaveCount(6);
  await name.fill('cochi');
  await expect(options.getByRole('listitem')).toHaveCount(1);
  await options.getByRole('button', { name: /Cochise/ }).click();
  await expect(name).toHaveValue('Cochise');
  await expect(options).toHaveCount(0);
  await expect(dialog.getByLabel('Grade')).toHaveValue('6b');
  await expect(dialog.getByLabel('Crag', { exact: true })).toHaveValue('Sergent');
  await expect(dialog.getByTestId('place-link')).toContainText('Cochise · Sergent · Valle Orco');

  // Another name is another route: the link goes back to the valley, and what Cochise filled goes.
  await name.fill('');
  await expect(options.getByRole('listitem')).toHaveCount(6);
  await expect(dialog.getByTestId('place-link')).not.toContainText('Cochise');
  await expect(dialog.getByLabel('Grade')).toHaveValue('');
  await name.fill('Via nuova');
  await expect(dialog).toContainText('Not in the list: the name stays as you typed it.');
  await dialog.getByRole('button', { name: 'Create and open' }).click();
  await expect(page.getByRole('heading', { name: 'Via nuova' })).toBeVisible();
});
