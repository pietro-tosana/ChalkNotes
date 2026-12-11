import { expect, test, type Locator, type Page } from '@playwright/test';
import { openTools } from './helpers';

async function openNewProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  await page.getByRole('dialog').getByLabel('Nome via / blocco').fill('Nodi');
  await page.getByRole('dialog').getByRole('button', { name: 'Crea e apri' }).click();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const at = (fx: number, fy: number) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });
  const tap = async (fx: number, fy: number) => {
    const p = at(fx, fy);
    await page.mouse.click(p.x, p.y);
  };
  return { canvas, at, tap };
}

const inspector = (page: Page) => page.getByTestId('inspector');
const pressed = (l: Locator) => expect(l).toHaveAttribute('aria-pressed', 'true');

test('place, edit, drag and delete nodes with auto numbering', async ({ page }) => {
  const { canvas, at, tap } = await openNewProject(page);

  // Nothing armed: a tap places nothing.
  await tap(0.5, 0.5);
  await expect(canvas).toHaveAttribute('data-nodes', '0');

  await page.getByRole('button', { name: 'Mano SX' }).click();
  await pressed(page.getByRole('button', { name: 'Mano SX' }));
  await tap(0.3, 0.7);
  await expect(canvas).toHaveAttribute('data-nodes', '1');
  await expect(inspector(page)).toContainText('Mano SX · mossa 1');

  await page.getByRole('button', { name: 'Mano DX' }).click();
  await tap(0.6, 0.5);
  await expect(inspector(page)).toContainText('Mano DX · mossa 2');

  // "Stessa mossa" applies to the next node only.
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await page.getByRole('button', { name: 'Stessa mossa' }).click();
  await page.getByRole('button', { name: 'Piede SX' }).click();
  await tap(0.35, 0.8);
  await expect(inspector(page)).toContainText('Piede SX · mossa 2');
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await expect(page.getByRole('button', { name: 'Stessa mossa' })).toHaveAttribute('aria-pressed', 'false');

  // Edit the right hand: hold type and note.
  await page.getByRole('button', { name: 'Piede SX' }).click(); // disarm
  await tap(0.6, 0.5);
  await expect(inspector(page)).toContainText('Mano DX');
  await page.getByRole('button', { name: 'Modifica' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('radio', { name: 'Tacca' }).click();
  await sheet.getByLabel('Nota').fill('pollice bloccato');
  await sheet.getByRole('button', { name: 'Chiudi' }).click();
  await expect(inspector(page)).toContainText('Mano DX · mossa 2 · Tacca');

  // Drag the selected node: it moves by the finger offset.
  const from = at(0.6, 0.5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y - 80, { steps: 6 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await page.mouse.click(from.x, from.y);
  await expect(inspector(page)).toHaveCount(0);
  await page.mouse.click(from.x + 60, from.y - 80);
  await expect(inspector(page)).toContainText('Mano DX');

  // One undo puts the whole drag back.
  await page.getByRole('button', { name: 'Annulla' }).click();
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await page.mouse.click(from.x, from.y);
  await expect(inspector(page)).toContainText('Mano DX');

  // Delete the first hand: moves stay consecutive.
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await tap(0.3, 0.7);
  await page.getByRole('button', { name: 'Elimina' }).click();
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  await tap(0.6, 0.5);
  await expect(inspector(page)).toContainText('Mano DX · mossa 1 · Tacca');

  // Persisted.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('canvas')).toHaveAttribute('data-nodes', '2');
});

test('drag a placed hold straight away, without selecting it first, and undo it', async ({ page }) => {
  const { canvas, at, tap } = await openNewProject(page);
  await page.getByRole('button', { name: 'Mano SX' }).click();
  await tap(0.3, 0.6);
  await page.getByRole('button', { name: 'Piede DX' }).click();
  await tap(0.6, 0.8);
  await page.getByRole('button', { name: 'Piede DX' }).click(); // disarm
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await expect(canvas).toHaveAttribute('data-nodes', '2');

  // Grab the unselected hand and move it: it follows the finger and gets selected.
  const from = at(0.3, 0.6);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 50, from.y - 70, { steps: 6 });
  await page.mouse.up();
  await expect(inspector(page)).toContainText('Mano SX');
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await page.mouse.click(from.x, from.y);
  await expect(inspector(page)).toHaveCount(0);
  await page.mouse.click(from.x + 50, from.y - 70);
  await expect(inspector(page)).toContainText('Mano SX');

  // A marker (a pin: its head sits 22 px above the point) can be grabbed the same way.
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await openTools(page);
  await page.getByRole('button', { name: 'Marker' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Riposo' }).click();
  await tap(0.7, 0.3);
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await page.getByRole('button', { name: 'Riposo' }).click(); // disarm
  const pin = at(0.7, 0.3);
  await page.mouse.move(pin.x, pin.y - 22);
  await page.mouse.down();
  await page.mouse.move(pin.x - 40, pin.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect(inspector(page)).toContainText('Riposo');
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await page.mouse.click(pin.x - 40, pin.y + 40);
  await expect(inspector(page)).toContainText('Riposo');
  await page.getByRole('button', { name: 'Deseleziona' }).click();

  // One undo per drag: back through the marker drag, the marker, then the hand drag.
  await page.getByRole('button', { name: 'Annulla' }).click();
  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(canvas).toHaveAttribute('data-markers', '0');
  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  await page.mouse.click(from.x, from.y);
  await expect(inspector(page)).toContainText('Mano SX');
});

test('markers and layers', async ({ page }) => {
  const { canvas, tap } = await openNewProject(page);
  await openTools(page);
  await page.getByRole('button', { name: 'Marker' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clip' }).click();
  await pressed(page.getByRole('button', { name: 'Clip' }));
  await tap(0.5, 0.3);
  await expect(canvas).toHaveAttribute('data-markers', '1');
  await expect(inspector(page)).toContainText('Clip');
  await page.getByRole('button', { name: 'Deseleziona' }).click();
  await page.getByRole('button', { name: 'Clip' }).click(); // disarm
  await expect(page.getByRole('button', { name: 'Marker' })).toBeVisible();

  // Hide the tactics layer: the marker can no longer be selected, and clips are disabled.
  await openTools(page);
  await page.getByRole('button', { name: 'Layer' }).click();
  const tactics = page.getByRole('dialog').getByRole('region', { name: 'Tattica' });
  await tactics.getByRole('switch', { name: 'Visibile' }).click();
  await expect(tactics.getByRole('switch', { name: 'Visibile' })).toHaveAttribute('aria-checked', 'false');
  // Lock movements: limb buttons are disabled.
  await page.getByRole('dialog').getByRole('region', { name: 'Movimenti' }).getByRole('switch', { name: 'Bloccato' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();
  await expect(page.getByRole('button', { name: 'Mano SX' })).toBeDisabled();
  await tap(0.5, 0.3 - 0.03);
  await expect(inspector(page)).toHaveCount(0);
  await openTools(page);
  await page.getByRole('button', { name: 'Marker' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Clip' })).toBeDisabled();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Caduta' })).toBeEnabled();
});
