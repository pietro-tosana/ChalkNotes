// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import type { CatalogPlace } from '../../src/catalog/types';
import { buildCatalog } from '../../src/catalog/static';
import { mockMap } from './helpers';

const VALLE = { source: 'osm' as const, id: 'relation/5', kind: 'area' as const, name: 'Valle Orco' };
const SERGENT: CatalogPlace = { source: 'osm', id: 'node/7', kind: 'crag', name: 'Sergent', lat: 45.457, lon: 7.3, boulder: true, parents: [VALLE] };
const catalog = buildCatalog([{ ...VALLE, lat: 45.45, lon: 7.3, parents: [] }, SERGENT], '2026-12-14T03:23:00Z', '© OpenStreetMap contributors');
/** The server keeps its data between specs: every run uses its own names. */
const run = Date.now().toString(36).slice(-6);

/** Another climber's phone. */
async function phone(browser: Browser, info: TestInfo): Promise<Page> {
  const context = await browser.newContext({ ...info.project.use, permissions: ['clipboard-read', 'clipboard-write'] });
  await mockMap(context, catalog);
  return context.newPage();
}

/** A two-hold boulder at Sergent, with a note on a hold and a pencil note on the drawing. */
async function drawBoulder(page: Page, name: string, linked = true) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  if (linked) await linkSergent(page);
  await dialog.getByLabel('Route / boulder name').fill(name);
  await dialog.getByLabel('Grade').selectOption('6B');
  await dialog.getByRole('button', { name: 'Create and open' }).click();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await page.getByRole('button', { name: 'Left hand' }).click();
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.6);
  await page.getByRole('button', { name: 'Right hand' }).click();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.4);
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog.getByLabel('Note').fill('Thumb on the crystal');
  await dialog.getByRole('button', { name: 'Done' }).click();
}

async function linkSergent(page: Page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Find crag or route' }).click();
  await dialog.getByLabel('Crag, sector or route').pressSequentially('serg');
  await dialog.getByRole('list', { name: 'Suggested crags' }).getByRole('button', { name: 'Open Sergent' }).click();
  await dialog.getByRole('button', { name: 'Use this place' }).click();
}

/** Username, age, rules, code: the first time only. Returns the code. */
async function setUp(page: Page, username: string): Promise<string> {
  const sheet = page.getByRole('dialog', { name: 'Choose a username' });
  const go = sheet.getByRole('button', { name: 'Continue' });
  await sheet.getByLabel('Username').fill(username);
  await expect(sheet.getByRole('status')).toContainText('Free.');
  await expect(go).toBeDisabled();
  await sheet.getByLabel('I am at least 16').check();
  await sheet.getByLabel(/I accept the rules/).check();
  await go.click();
  const code = await page.getByTestId('recovery-code').innerText();
  expect(code).toMatch(/^\w{4}-\w{4}-\w{4}-\w{4}$/);
  await page.getByRole('button', { name: 'I have saved it' }).click();
  return code;
}

async function publish(page: Page, name: string) {
  await page.goto('/#/projects');
  await page.getByRole('button', { name: `More actions for ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  return page.getByRole('dialog', { name: 'Publish the beta' });
}

test('a beta goes public with its notes; another climber finds it, thanks its author and saves it', async ({ browser }, info) => {
  test.setTimeout(60_000);
  const route = `Fessura ${run}`;
  const author = `marta_${run}`;
  const marta = await phone(browser, info);
  await drawBoulder(marta, route);
  const check = await publish(marta, route);
  await expect(check).toContainText('It will be on the map at Sergent');
  await expect(check).toContainText('All the notes on the drawing');
  await expect(check).toContainText('There is 1 note: read it again');
  await expect(check).toContainText('Diary, attempts and logged falls');
  await check.getByRole('button', { name: 'Publish' }).click();
  const code = await setUp(marta, author);
  await expect(marta.getByRole('dialog', { name: 'It is public.' })).toBeVisible();

  // Luca only looks: no profile needed.
  const luca = await phone(browser, info);
  await luca.goto('/#/explore');
  await expect(luca.getByTestId('community-map').locator('.chalk-map')).toHaveAttribute('data-ready', 'true');
  await expect(luca.getByTestId('community-map')).toHaveAttribute('data-pins', '1');
  const latest = luca.getByRole('list', { name: 'Just published' });
  await expect(latest.getByRole('button', { name: new RegExp(route) })).toContainText(`by ${author}`);
  await luca.getByRole('list', { name: 'Crags with public beta' }).getByRole('button', { name: /Sergent/ }).click();
  await luca.getByRole('list', { name: route }).getByRole('button', { name: new RegExp(author) }).click();
  await expect(luca.getByTestId('canvas')).toHaveAttribute('data-nodes', '2');
  await expect(luca.getByRole('region', { name: 'Notes on the holds' })).toContainText('Thumb on the crystal');

  // A thank you asks for a username the first time, then counts.
  await luca.getByRole('button', { name: 'Say thanks' }).click();
  await setUp(luca, `luca_${run}`);
  await expect(luca.getByRole('button', { name: 'Thanks · 1' })).toHaveAttribute('aria-pressed', 'true');

  await luca.getByRole('button', { name: 'Save to my notebook' }).click();
  await expect(luca).toHaveURL(/#\/p\//);
  await expect(luca.getByRole('banner')).toContainText(`beta by ${author}`);
  await luca.goto('/#/projects');
  await expect(luca.getByRole('list', { name: 'My projects' })).toContainText(route);

  // Marta finds her profile on another phone with the code, and sees the thank you.
  const newPhone = await phone(browser, info);
  await newPhone.goto('/#/profile');
  await newPhone.getByRole('button', { name: 'I already have a profile' }).click();
  await newPhone.getByLabel('Username').fill(author);
  await newPhone.getByLabel('Recovery code').fill(code.toLowerCase());
  await newPhone.getByRole('button', { name: 'Find it' }).click();
  await expect(newPhone.getByTestId('username')).toHaveText(author);
  await expect(newPhone.getByRole('list', { name: 'Your public betas' })).toContainText('1 thank you');

  // She deletes it from there: the beta goes, Luca keeps his copy without her name.
  await newPhone.getByRole('button', { name: 'Delete the profile' }).click();
  await newPhone.getByRole('dialog').getByRole('button', { name: 'Delete the profile' }).click();
  await expect(newPhone.getByTestId('notice')).toContainText('Profile deleted.');
  await luca.reload();
  await expect(luca.getByRole('list', { name: 'My projects' })).toContainText(route);
  await expect(luca.getByRole('list', { name: 'My projects' })).not.toContainText(author);
  await luca.goto('/#/explore');
  await expect(luca.getByText('Just published')).toBeVisible();
  await expect(luca.getByRole('button', { name: new RegExp(route) })).toHaveCount(0);
  for (const p of [marta, luca, newPhone]) await p.context().close();
});

test('a project without a place asks for it, then is updated and taken down', async ({ browser }, info) => {
  const route = `Placca ${run}`;
  const page = await phone(browser, info);
  await drawBoulder(page, route, false);
  let sheet = await publish(page, route);
  await expect(sheet).toContainText('First say where it is');
  await sheet.getByRole('button', { name: 'Add the place' }).click();
  await linkSergent(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  sheet = page.getByRole('dialog', { name: 'Publish the beta' });
  await expect(sheet).toContainText('It will be on the map at Sergent');
  await sheet.getByRole('button', { name: 'Publish' }).click();
  await setUp(page, `anna_${run}`);
  await page.getByRole('dialog', { name: 'It is public.' }).getByRole('button', { name: 'See it' }).click();
  await expect(page.getByRole('region', { name: 'Notes on the holds' })).toContainText('Thumb on the crystal');

  // A change stays on the phone until the public beta is updated.
  await page.goto('/#/projects');
  await page.getByRole('button', { name: `More actions for ${route}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit details' }).click();
  await page.getByRole('dialog').getByLabel('Grade').selectOption('6C');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Profile' }).click();
  const mine = page.getByRole('list', { name: 'Your public betas' });
  await expect(mine).toContainText('changes to publish');
  await mine.getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Update the public beta' }).click();
  await expect(mine).toContainText('up to date');
  await expect(mine).toContainText('6C');

  await mine.getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Take it down' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Nothing public yet')).toBeVisible();
  await page.context().close();
});

test('two reports hide a beta until the moderator puts it back', async ({ browser }, info) => {
  const route = `Tetto ${run}`;
  const boss = await phone(browser, info);
  await drawBoulder(boss, route);
  const sheet = await publish(boss, route);
  await sheet.getByRole('button', { name: 'Publish' }).click();
  await setUp(boss, 'the_boss');
  await boss.getByRole('button', { name: 'See it' }).click();
  await expect(boss.getByRole('button', { name: 'Save to my notebook' })).toBeVisible();
  const url = boss.url();

  for (const n of [1, 2]) {
    const page = await phone(browser, info);
    await page.goto(url);
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Report' }).click();
    await page.getByRole('dialog').getByLabel('Closed crag, or one not to be made public').check();
    await page.getByRole('dialog').getByLabel('Explain briefly (optional)').fill(`Closed for nesting ${n}`);
    await page.getByRole('dialog').getByRole('button', { name: 'Send the report' }).click();
    await expect(page.getByRole('dialog')).toContainText('Thank you');
    if (n === 2) {
      await page.reload();
      await expect(page.getByRole('alert')).toContainText('This beta is not public');
    }
    await page.context().close();
  }

  await boss.goto('/#/profile');
  await expect(boss.getByRole('list', { name: 'Your public betas' })).toContainText('hidden, being checked');
  await boss.getByRole('button', { name: 'Moderation' }).click();
  const item = boss.getByRole('article', { name: route });
  await expect(item).toContainText('Hidden, to check · 2 reports');
  await expect(item).toContainText('Closed for nesting 2');
  await item.getByRole('button', { name: 'Put it back' }).click();
  await expect(boss.getByText('Nothing to check.')).toBeVisible();
  await boss.goto('/#/explore');
  await expect(boss.getByRole('list', { name: 'Just published' })).toContainText(route);
  await boss.context().close();
});

test('without the server the notebook works and Explore says so', async ({ page, context }) => {
  await mockMap(context, catalog);
  await context.route('http://localhost:8787/**', (route) => route.abort());
  await page.goto('/#/explore');
  await expect(page.getByRole('alert')).toContainText('Your notebook works all the same');
  await page.getByRole('radio', { name: 'Mine' }).click();
  await expect(page.getByTestId('project-map')).toBeVisible();
});
