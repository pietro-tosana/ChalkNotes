// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { openTools } from './helpers';

const photo = fileURLToPath(new URL('../../public/pwa-192.png', import.meta.url));

async function openNewProject(page: Page, name = 'Crux test') {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByLabel('Route / boulder name').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create and open' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  return canvas;
}

test('blueprint pattern, undo/redo and persistence', async ({ page }) => {
  const canvas = await openNewProject(page);
  await expect(canvas).toHaveAttribute('data-mode', 'blueprint');
  await expect(canvas).toHaveAttribute('data-pattern', 'grid');

  await openTools(page);
  await page.getByRole('button', { name: 'Background' }).click();
  await page.getByRole('radio', { name: 'Dots' }).click();
  await expect(canvas).toHaveAttribute('data-pattern', 'dots');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(canvas).toHaveAttribute('data-pattern', 'grid');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(canvas).toHaveAttribute('data-pattern', 'dots');

  // Autosave is debounced: wait for it, then reload.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('canvas')).toHaveAttribute('data-pattern', 'dots');
});

test('the sides of the route are on by default and can be hidden', async ({ page }) => {
  const canvas = await openNewProject(page);
  await expect(canvas).toHaveAttribute('data-sides', 'true');
  await openTools(page);
  await page.getByRole('button', { name: 'Background' }).click();
  const sides = page.getByRole('switch', { name: 'Sides of the route' });
  await expect(sides).toBeChecked();
  await sides.click();
  await expect(canvas).toHaveAttribute('data-sides', 'false');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(canvas).toHaveAttribute('data-sides', 'true');
});

test('pick the rock of the blueprint, undo it, leave it out of the shared image', async ({ page }) => {
  const canvas = await openNewProject(page);
  await expect(canvas).toHaveAttribute('data-rock', 'none');
  await openTools(page);
  await page.getByRole('button', { name: 'Background' }).click();
  const rocks = page.getByRole('radiogroup', { name: 'Rock' });
  await expect(rocks.getByRole('radio', { name: 'None' })).toBeChecked();
  await rocks.getByRole('radio', { name: 'Red limestone' }).click();
  await expect(canvas).toHaveAttribute('data-rock', 'limestoneRed');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(canvas).toHaveAttribute('data-rock', 'none');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(canvas).toHaveAttribute('data-rock', 'limestoneRed');

  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('canvas')).toHaveAttribute('data-rock', 'limestoneRed');

  await page.getByRole('button', { name: 'Export' }).click();
  const section = page.getByRole('region', { name: 'Image (PNG)' });
  await expect(section.getByTestId('export-png-name')).toBeVisible();
  const texture = section.getByRole('switch', { name: 'Rock texture' });
  await expect(texture).toBeChecked();
  await texture.click();
  await expect(texture).not.toBeChecked();
  await expect(section.getByTestId('export-png-name')).toBeVisible();
});

test('import a photo, adjust it, switch back to blueprint', async ({ page }) => {
  const canvas = await openNewProject(page);
  await openTools(page);
  await page.getByRole('button', { name: 'Background' }).click();
  await page.getByTestId('photo-input').setInputFiles(photo);
  await expect(canvas).toHaveAttribute('data-mode', 'photo');
  // The empty project takes the square photo's ratio.
  await expect(canvas).toHaveAttribute('data-ratio', '1.0000');

  const bw = page.getByRole('switch', { name: 'Black and white' });
  await expect(bw).toBeChecked();
  await bw.uncheck();
  await expect(bw).not.toBeChecked();

  await page.getByRole('radio', { name: 'Blueprint' }).click();
  await expect(canvas).toHaveAttribute('data-mode', 'blueprint');
  await page.getByRole('radio', { name: 'Photo' }).click();
  await expect(canvas).toHaveAttribute('data-mode', 'photo');
  await expect(page.getByRole('switch', { name: 'Black and white' })).not.toBeChecked();

  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('canvas')).toHaveAttribute('data-mode', 'photo');
});

test('wheel zoom changes the view and "Fit" restores it', async ({ page }) => {
  const canvas = await openNewProject(page);
  const fit = await canvas.getAttribute('data-scale');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  await expect(canvas).not.toHaveAttribute('data-scale', fit!);
  expect(Number(await canvas.getAttribute('data-scale'))).toBeGreaterThan(Number(fit));
  await page.getByRole('button', { name: 'Fit' }).click();
  await expect(canvas).toHaveAttribute('data-scale', fit!);
});

test('a one-finger drag pans the canvas', async ({ page }) => {
  const canvas = await openNewProject(page);
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const before = await canvas.screenshot();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 80, { steps: 5 });
  await page.mouse.up();
  const after = await canvas.screenshot();
  expect(after.equals(before)).toBe(false);
});

test('editor buttons are at least 44px', async ({ page }) => {
  await openNewProject(page);
  await openTools(page);
  await page.getByRole('button', { name: 'Background' }).click();
  const sizes = await page.getByRole('button').evaluateAll((els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { label: e.textContent || e.getAttribute('aria-label'), w: r.width, h: r.height };
      }),
  );
  expect(sizes.filter((s) => s.w < 44 || s.h < 44)).toEqual([]);
});

/** Drags with the mouse from one screen point to another, in small steps. */
async function pull(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
  await page.mouse.up();
}

/** Screen rect of the sheet (box) from the canvas viewport attributes. */
async function sheetRect(page: Page) {
  const canvas = page.getByTestId('canvas');
  const c = (await canvas.boundingBox())!;
  const r = await canvas.evaluate((el) => {
    const d = (el as HTMLElement).dataset;
    return { x: Number(d.vx), y: Number(d.vy), scale: Number(d.scale), ratio: Number(d.ratio) };
  });
  const w = 1000 * r.scale;
  return { left: c.x + r.x, top: c.y + r.y, width: w, height: w / r.ratio };
}

test('pull a sheet edge like a rubber band to add a sheet, and undo it', async ({ page }) => {
  const canvas = await openNewProject(page);
  await expect(canvas).toHaveAttribute('data-ratio', '0.7500');
  await expect(canvas).toHaveAttribute('data-extendable', 'top bottom left right');

  // Lift the sheet a bit first: at "fit" its bottom edge sits under the "offline ready" toast.
  let s = await sheetRect(page);
  await pull(page, { x: s.left + s.width / 2, y: s.top + s.height / 2 }, 0, -150);
  await expect(canvas).toHaveAttribute('data-ratio', '0.7500');

  // A short pull springs back: nothing is added.
  s = await sheetRect(page);
  await pull(page, { x: s.left + s.width / 2, y: s.top + s.height - 4 }, 0, 30);
  await expect(canvas).toHaveAttribute('data-ratio', '0.7500');

  // Pulling the bottom edge down far enough adds 15 cells: 1000 × 1333 → 1000 × 2083.
  const before = s;
  await pull(page, { x: s.left + s.width / 2, y: s.top + s.height - 4 }, 0, 120);
  await expect(canvas).toHaveAttribute('data-ratio', '0.4800');
  // The view did not jump: the top-left corner and the width are where they were.
  s = await sheetRect(page);
  expect(s.left).toBeCloseTo(before.left, 0);
  expect(s.top).toBeCloseTo(before.top, 0);
  expect(s.width).toBeCloseTo(before.width, 0);

  // Pulling the right edge outwards adds 10 cells: 1500 × 2083.
  const mid = (await canvas.boundingBox())!;
  await pull(page, { x: s.left + s.width - 4, y: mid.y + mid.height / 2 }, 110, 0);
  await expect(canvas).toHaveAttribute('data-ratio', '0.7200');

  // Pushing the left edge inwards takes 10 empty cells away again: 1000 × 2083.
  s = await sheetRect(page);
  await expect(canvas).toHaveAttribute('data-shrinkable', /left/);
  await pull(page, { x: s.left + 4, y: mid.y + mid.height / 2 }, 100, 0);
  await expect(canvas).toHaveAttribute('data-ratio', '0.4800');

  // Back to the width of a new sheet: moving inwards from that edge just pans.
  await expect(canvas).not.toHaveAttribute('data-shrinkable', /left/);
  s = await sheetRect(page);
  await pull(page, { x: s.left + 4, y: mid.y + mid.height / 2 }, 100, 0);
  await expect(canvas).toHaveAttribute('data-ratio', '0.4800');

  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(canvas).toHaveAttribute('data-ratio', '0.7500');
});

test('push an edge back inwards to shorten the sheet, unless something is drawn on the strip', async ({ page }) => {
  const canvas = await openNewProject(page);
  await expect(canvas).toHaveAttribute('data-shrinkable', '');
  let s = await sheetRect(page);
  await pull(page, { x: s.left + s.width / 2, y: s.top + s.height / 2 }, 0, -150);
  s = await sheetRect(page);
  await pull(page, { x: s.left + s.width / 2, y: s.top + s.height - 4 }, 0, 120);
  await expect(canvas).toHaveAttribute('data-ratio', '0.4800');
  await expect(canvas).toHaveAttribute('data-shrinkable', 'top bottom');

  // A hold on the new strip keeps it. Lift the sheet so its bottom is above the toolbar.
  s = await sheetRect(page);
  await pull(page, { x: s.left + s.width / 2, y: s.top + s.height / 2 }, 0, -300);
  s = await sheetRect(page);
  await page.getByRole('button', { name: 'Right hand' }).click();
  await page.mouse.click(s.left + s.width / 2, s.top + s.height - 70);
  await expect(canvas).toHaveAttribute('data-nodes', '1');
  await pull(page, { x: s.left + s.width / 4, y: s.top + s.height - 4 }, 0, -120);
  await expect(canvas).toHaveAttribute('data-ratio', '0.4800');

  // Without it, the strip goes and the sheet is back to its first size.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(canvas).toHaveAttribute('data-nodes', '0');
  s = await sheetRect(page);
  await pull(page, { x: s.left + s.width / 4, y: s.top + s.height - 4 }, 0, -120);
  await expect(canvas).toHaveAttribute('data-ratio', '0.7500');
  await expect(canvas).toHaveAttribute('data-shrinkable', '');
});

test('a photo sheet has no edges to pull', async ({ page }) => {
  const canvas = await openNewProject(page);
  await openTools(page);
  await page.getByRole('button', { name: 'Background' }).click();
  await page.getByTestId('photo-input').setInputFiles(photo);
  await expect(canvas).toHaveAttribute('data-mode', 'photo');
  await expect(canvas).toHaveAttribute('data-extendable', '');
});

test('the style choice has no multi-pitch', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  const styles = page.getByRole('dialog').getByRole('radiogroup', { name: 'Style' }).getByRole('radio');
  await expect(styles).toHaveText(['Boulder', 'Lead']);
});

test('the bottom bar folds away, comes back, and remembers it', async ({ page }) => {
  const canvas = await openNewProject(page);
  const limbs = page.getByRole('group', { name: 'Limb to place' });
  await expect(limbs).toBeVisible();
  const before = (await canvas.boundingBox())!.height;

  await openTools(page);
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(limbs).toHaveCount(0);
  await expect.poll(async () => (await canvas.boundingBox())!.height).toBeGreaterThan(before);
  // Play and Adatta float over the wall.
  await expect(page.getByRole('button', { name: 'Fit' })).toBeVisible();

  await page.reload();
  await expect(canvas.locator('canvas').first()).toBeVisible();
  await expect(limbs).toHaveCount(0);
  await page.getByRole('button', { name: 'Show tools' }).click();
  await expect(limbs).toBeVisible();
});

test('the eye hides the whole drawing; arming a limb shows it again', async ({ page }) => {
  const canvas = await openNewProject(page);
  const box = (await canvas.boundingBox())!;
  await page.getByRole('button', { name: 'Left hand' }).click();
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.5);
  await expect(canvas).toHaveAttribute('data-nodes', '1');
  await expect(page.getByTestId('inspector')).toBeVisible();

  await page.getByRole('button', { name: 'Hide the drawing' }).click();
  await expect(canvas).toHaveAttribute('data-drawings', 'hidden');
  // Hiding drops the selection and the armed limb: a tap places nothing.
  await expect(page.getByTestId('inspector')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Left hand' })).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.4);
  await expect(canvas).toHaveAttribute('data-nodes', '1');
  await expect(page.getByRole('button', { name: 'Show the drawing' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Right hand' }).click();
  await expect(canvas).toHaveAttribute('data-drawings', 'shown');
  await page.getByRole('button', { name: 'Right hand' }).click(); // disarm
  await page.getByRole('button', { name: 'Hide the drawing' }).click();
  await page.getByRole('button', { name: 'Show the drawing' }).click();
  await expect(canvas).toHaveAttribute('data-drawings', 'shown');
});

test('a route can have its own hand colours, and go back to the defaults', async ({ page }) => {
  await openNewProject(page);
  await openTools(page);
  await page.getByRole('button', { name: 'Colours', exact: true }).click();
  const colours = page.getByTestId('route-colors');
  const left = colours.getByRole('radiogroup', { name: 'Left hand and foot' });
  await expect(left.getByRole('radio', { name: 'Blue' })).toHaveAttribute('aria-checked', 'true');
  await expect(colours.getByRole('button', { name: 'Use the default colours' })).toHaveCount(0);

  await left.getByRole('radio', { name: 'Green' }).click();
  await expect(left.getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true');
  // The limb buttons follow the route's colours.
  const leftHand = page.getByRole('button', { name: 'Left hand' }).locator('circle');
  const fill = () => leftHand.evaluate((el) => getComputedStyle(el).fill);
  expect(await fill()).toBe('rgb(31, 138, 76)'); // green
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.waitForTimeout(800);
  await page.reload();
  await openTools(page);
  await page.getByRole('button', { name: 'Colours', exact: true }).click();
  await expect(left.getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true');

  // Taking the other side's colour swaps the two.
  const right = colours.getByRole('radiogroup', { name: 'Right hand and foot' });
  await right.getByRole('radio', { name: 'Green' }).click();
  await expect(left.getByRole('radio', { name: 'Orange' })).toHaveAttribute('aria-checked', 'true');

  await colours.getByRole('button', { name: 'Use the default colours' }).click();
  await expect(left.getByRole('radio', { name: 'Blue' })).toHaveAttribute('aria-checked', 'true');
  await expect(colours.getByRole('button', { name: 'Use the default colours' })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  expect(await fill()).toBe('rgb(31, 95, 191)'); // blue, the default
});

test('full screen hides the bars and a tap brings them back without editing', async ({ page }) => {
  const canvas = await openNewProject(page);
  const header = page.getByRole('heading', { name: 'Crux test' });
  const limbs = page.getByRole('group', { name: 'Limb to place' });
  const before = (await canvas.boundingBox())!.height;
  await page.getByRole('button', { name: 'Left hand' }).click();

  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect(canvas).toHaveAttribute('data-fullscreen', 'true');
  await expect(header).toHaveCount(0);
  await expect(limbs).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Fit' })).toHaveCount(0);
  await expect.poll(async () => (await canvas.boundingBox())!.height).toBeGreaterThan(before);

  // The tap only brings the bars back: the armed hand was dropped, nothing is placed.
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect(header).toBeVisible();
  await expect(limbs).toBeVisible();
  await expect(canvas).not.toHaveAttribute('data-fullscreen', 'true');
  await expect(canvas).toHaveAttribute('data-nodes', '0');
});
