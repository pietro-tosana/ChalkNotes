import { expect, test, type Locator, type Page } from '@playwright/test';
import { openTools } from './helpers';

/** Project with 1: left hand (with a note), a clip after 1, 2: right hand. */
async function sampleProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  await page.getByRole('dialog').getByLabel('Nome via / blocco').fill('Playback');
  await page.getByRole('dialog').getByRole('button', { name: 'Crea e apri' }).click();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const at = (fx: number, fy: number) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });
  const tap = async (fx: number, fy: number) => {
    const p = at(fx, fy);
    await page.mouse.click(p.x, p.y);
  };

  await page.getByRole('button', { name: 'Mano SX' }).click();
  await tap(0.3, 0.7);
  await page.getByRole('button', { name: 'Modifica' }).click();
  await page.getByRole('dialog').getByLabel('Nota').fill('pollice sul cristallo');
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await page.getByRole('button', { name: 'Mano SX' }).click(); // disarm

  await openTools(page);
  await page.getByRole('button', { name: 'Marker' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clip' }).click();
  await tap(0.45, 0.6);
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await page.getByRole('button', { name: 'Clip' }).click(); // disarm

  await page.getByRole('button', { name: 'Mano DX' }).click();
  await tap(0.6, 0.5);
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  /** Screen point now of the wall spot that was at (fx, fy) of the canvas when the project was drawn. */
  const v0 = await view(canvas);
  const now = async (fx: number, fy: number) => {
    const v = await view(canvas);
    const b = (await canvas.boundingBox())!;
    const wx = (box.width * fx - v0.x) / v0.scale;
    const wy = (box.height * fy - v0.y) / v0.scale;
    return { x: b.x + wx * v.scale + v.x, y: b.y + wy * v.scale + v.y };
  };
  return { canvas, tap, now, v0 };
}

async function view(canvas: Locator) {
  const n = async (a: string) => Number(await canvas.getAttribute(a));
  return { x: await n('data-vx'), y: await n('data-vy'), scale: await n('data-scale') };
}

test('play the sequence step by step, then go back to editing', async ({ page }) => {
  const { canvas, now, v0 } = await sampleProject(page);
  const step = page.getByTestId('playback-step');

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-playback', '0');
  await expect(step).toContainText('Mossa 1 di 2');
  await expect(step).toContainText('Mano SX');
  await expect(step).toContainText('pollice sul cristallo');
  // The editing toolbar is gone, and so is undo.
  await expect(page.getByRole('button', { name: 'Mano SX' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Annulla' })).toBeDisabled();

  // It plays on by itself: clip, then move 2, then it stops on the last step.
  await page.getByRole('button', { name: 'Velocità: Normale' }).click();
  await expect(page.getByRole('button', { name: 'Velocità: Veloce' })).toBeVisible();
  await expect(step).toContainText('Clip', { timeout: 6000 });
  await expect(step).toContainText('dopo la mossa 1');
  await expect(step).toContainText('Mossa 2 di 2', { timeout: 6000 });
  await expect(page.getByRole('button', { name: 'Ricomincia' })).toBeVisible({ timeout: 6000 });

  // Manual stepping.
  await page.getByRole('button', { name: 'Passo precedente' }).click();
  await expect(step).toContainText('Clip');
  await expect(page.getByRole('button', { name: 'Riproduci' })).toBeVisible();
  await page.getByRole('button', { name: 'Passo successivo' }).click();
  await expect(step).toContainText('Mossa 2 di 2');

  // A tap on a node jumps to its move; a tap elsewhere places nothing.
  const hand = await now(0.3, 0.7);
  await page.mouse.click(hand.x, hand.y);
  await expect(canvas).toHaveAttribute('data-playback', '0');
  const empty = await now(0.8, 0.2);
  await page.mouse.click(empty.x, empty.y);
  await expect(canvas).toHaveAttribute('data-nodes', '2');

  await page.getByRole('button', { name: 'Esci dal playback' }).click();
  await expect(canvas).not.toHaveAttribute('data-playback');
  await expect(page.getByRole('button', { name: 'Mano SX' })).toBeVisible();
  // The editing view comes back.
  await expect.poll(() => view(canvas)).toEqual(v0);
});

test('play is off until there is a move', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  await page.getByRole('dialog').getByLabel('Nome via / blocco').fill('Vuoto');
  await page.getByRole('dialog').getByRole('button', { name: 'Crea e apri' }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
});
