import { expect, test, type Page } from '@playwright/test';

async function openWithMoves(page: Page, style: 'Boulder' | 'Lead') {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Nome via / blocco').fill('Diario');
  await form.getByRole('radio', { name: style }).click();
  await form.getByRole('button', { name: 'Crea e apri' }).click();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const tap = (fx: number, fy: number) => page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  for (const [limb, x, y] of [
    ['Mano SX', 0.3, 0.7],
    ['Mano DX', 0.6, 0.5],
    ['Mano SX', 0.4, 0.3],
  ] as const) {
    await page.getByRole('button', { name: limb }).click();
    await tap(x, y);
    await page.getByRole('button', { name: 'Deseleziona' }).click();
    await page.getByRole('button', { name: limb }).click(); // disarm
  }
  await expect(canvas).toHaveAttribute('data-nodes', '3');
  return { canvas, tap };
}

test('log a fall on a hold and a send, then undo one', async ({ page }) => {
  const { canvas, tap } = await openWithMoves(page, 'Lead');
  const status = page.getByTestId('diary-status');

  await page.getByRole('button', { name: 'Diario' }).click();
  await expect(status).toContainText('Oggi · nessun tentativo');
  await expect(page.getByRole('button', { name: 'Mano SX' })).toHaveCount(0);

  // Fall: pick the hold on the wall, then the reason.
  await page.getByRole('button', { name: 'Caduto' }).click();
  await expect(canvas).toHaveAttribute('data-diary', 'pick');
  await expect(status).toContainText('Tocca la presa dove sei caduto');
  await tap(0.9, 0.1); // empty spot: still waiting, nothing placed
  await expect(canvas).toHaveAttribute('data-diary', 'pick');
  await expect(canvas).toHaveAttribute('data-nodes', '3');
  await tap(0.6, 0.5);
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('Caduto sulla mossa 2');
  await sheet.getByRole('radio', { name: 'Piede scivolato' }).click();
  await sheet.getByLabel('Nota').fill('piede alto');
  await sheet.getByRole('button', { name: 'Salva tentativo' }).click();
  await expect(status).toContainText('Oggi · 1 tentativo');
  await expect(status).toContainText('Tentativo 1: caduto sulla mossa 2 · Piede scivolato');

  // Fall without a hold: the move comes from the stepper.
  await page.getByRole('button', { name: 'Caduto' }).click();
  await page.getByRole('button', { name: 'Senza presa' }).click();
  await sheet.getByRole('button', { name: 'Aumenta' }).click();
  await sheet.getByRole('button', { name: 'Aumenta' }).click();
  await sheet.getByRole('button', { name: 'Aumenta' }).click();
  await expect(sheet).toContainText('Caduto sulla mossa 3');
  await sheet.getByRole('button', { name: 'Salva tentativo' }).click();
  await expect(status).toContainText('Tentativo 2: caduto sulla mossa 3');

  // Send: one tap.
  await page.getByRole('button', { name: 'Catena!' }).click();
  await expect(status).toContainText('Oggi · 3 tentativi');
  await expect(status).toContainText('Tentativo 3: in catena!');

  // Undo takes back the last attempt.
  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(status).toContainText('Oggi · 2 tentativi');

  // It is saved: still there after a reload.
  await page.waitForTimeout(800);
  await page.reload();
  await page.getByRole('button', { name: 'Diario' }).click();
  await expect(status).toContainText('Oggi · 2 tentativi');

  await page.getByRole('button', { name: 'Esci dal diario' }).click();
  await expect(page.getByRole('button', { name: 'Mano SX' })).toBeVisible();
});

test('a boulder is sent with Top', async ({ page }) => {
  await openWithMoves(page, 'Boulder');
  await page.getByRole('button', { name: 'Diario' }).click();
  await page.getByRole('button', { name: 'Top!' }).click();
  await expect(page.getByTestId('diary-status')).toContainText('Tentativo 1: top!');
});
