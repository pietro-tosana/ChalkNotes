// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test, type Page } from '@playwright/test';

/** Draws a two-hold boulder with a note, and gives its link from the ⋯ menu. */
async function makeAndShare(page: Page): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByLabel('Route / boulder name').fill('Bimbaluna');
  await page.getByRole('dialog').getByLabel('Grade').selectOption('7B+');
  await page.getByRole('dialog').getByRole('button', { name: 'Create and open' }).click();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await page.getByRole('button', { name: 'Left hand' }).click();
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.6);
  await page.getByRole('button', { name: 'Right hand' }).click();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.4);
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Note').fill('Thumb on the crystal');
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Back' }).click();

  await page.getByRole('button', { name: 'More actions for Bimbaluna' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Share link' }).click();
  await page.getByRole('dialog', { name: 'Share link' }).getByTestId('copy-link').click();
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('Link copied.');
  return page.evaluate(() => navigator.clipboard.readText());
}

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('a beta travels in a link: a friend looks, plays and saves it, with nothing installed', async ({ page, browser }, info) => {
  const url = await makeAndShare(page);
  expect(url).toMatch(/^http:\/\/localhost:4173\/#\/b\/1[\w-]+$/);
  expect(url.length).toBeLessThan(300);

  // A friend's phone: never saw ChalkNotes, and speaks Italian.
  const context = await browser.newContext({ ...info.project.use, storageState: { cookies: [], origins: [] }, locale: 'it-IT' });
  const friend = await context.newPage();
  const asked: string[] = [];
  friend.on('request', (r) => asked.push(r.url()));
  await friend.goto(url);
  await expect(friend.getByRole('heading', { name: 'Bimbaluna 7B+' })).toBeVisible();
  const bar = friend.getByRole('region', { name: 'Beta condiviso' });
  await expect(bar).toContainText('Un beta condiviso con te · 2 mosse');
  const canvas = friend.getByTestId('canvas');
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  await expect(friend.getByTestId('tour')).toHaveCount(0);
  // The beta itself is never sent to a server.
  expect(asked.filter((u) => u.includes(url.split('#/b/')[1]!.slice(0, 30)))).toEqual([]);

  // Played move by move, notes included.
  await friend.getByRole('button', { name: 'Play' }).click();
  await expect(friend.getByRole('navigation', { name: 'Playback' })).toBeVisible();
  await friend.getByRole('button', { name: 'Passo successivo' }).click();
  await expect(friend.getByTestId('playback-step')).toContainText('Thumb on the crystal');
  await friend.getByRole('button', { name: 'Esci dal playback' }).click();

  // Saved: it opens in the friend's own notebook, still in Italian after a restart.
  await bar.getByRole('button', { name: 'Salva nel mio quaderno' }).click();
  await expect(friend).toHaveURL(/#\/p\//);
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  await friend.goto('/#/projects');
  await friend.reload();
  const list = friend.getByRole('list', { name: 'I miei progetti' });
  await expect(list.getByText('Bimbaluna')).toHaveCount(1);
  await expect(list).toContainText('Burden of Dreams');

  // The same link again finds the saved copy instead of making another.
  await friend.goto(url);
  await friend.getByRole('button', { name: 'Apri nel mio quaderno' }).click();
  await expect(friend).toHaveURL(/#\/p\//);
  await context.close();
});

test('tapping a hold of a shared beta shows its note, and nothing can be moved', async ({ page }) => {
  const url = await makeAndShare(page);
  await page.goto(url);
  const canvas = page.getByTestId('canvas');
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  const wall = (await canvas.boundingBox())!;
  // The second hold: find it by tapping up the middle of the wall.
  const row = page.getByTestId('shared-item');
  let found: { x: number; y: number } | null = null;
  for (let i = 3; i < 17 && !found; i++) {
    for (const fx of [0.4, 0.5, 0.6]) {
      const p = { x: wall.x + wall.width * fx, y: wall.y + (wall.height * i) / 20 };
      await page.mouse.click(p.x, p.y);
      if ((await row.count()) && (await row.innerText()).includes('Thumb on the crystal')) {
        found = p;
        break;
      }
    }
  }
  expect(found).not.toBeNull();
  await expect(row).toContainText('Right hand · move 2');

  // A selected hold is dragged in the editor; here the finger only pans.
  const before = Number(await canvas.getAttribute('data-vx'));
  await page.mouse.move(found!.x, found!.y);
  await page.mouse.down();
  await page.mouse.move(found!.x + 60, found!.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Number(await canvas.getAttribute('data-vx'))).toBeCloseTo(before + 60, 0);
});

test('a pasted message opens the beta, a cut link says so', async ({ page }) => {
  const url = await makeAndShare(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.goto('/#/projects');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Open a link/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Open a link' });
  await sheet.getByLabel('Paste the link here').fill('no link here');
  await sheet.getByRole('button', { name: 'Open the beta' }).click();
  await expect(sheet.getByRole('alert')).toContainText('no ChalkNotes beta link');
  await sheet.getByLabel('Paste the link here').fill(`Here is my beta: ${url} see you!`);
  await sheet.getByRole('button', { name: 'Open the beta' }).click();
  await expect(page.getByRole('region', { name: 'Shared beta' })).toBeVisible();

  await page.goto(url.slice(0, -20));
  await expect(page.getByRole('alert')).toContainText('incomplete or damaged');
  await page.getByRole('button', { name: 'Go to ChalkNotes' }).click();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
});
