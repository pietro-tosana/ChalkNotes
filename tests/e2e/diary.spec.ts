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

/** Editor → diary page → back on the wall in logging mode. */
async function startLogging(page: Page) {
  await page.getByRole('button', { name: 'Diario' }).click();
  await page.getByRole('button', { name: 'Registra tentativi' }).click();
  await expect(page.getByTestId('diary-status')).toBeVisible();
}

test('log a fall on a hold and a send, then undo one', async ({ page }) => {
  const { canvas, tap } = await openWithMoves(page, 'Lead');
  const status = page.getByTestId('diary-status');

  await startLogging(page);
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
  await expect(status).toContainText('Oggi · 2 tentativi');

  await page.getByRole('button', { name: 'Esci dal diario' }).click();
  await expect(page.getByRole('button', { name: 'Mano SX' })).toBeVisible();
});

test('a boulder is sent with Top', async ({ page }) => {
  await openWithMoves(page, 'Boulder');
  await startLogging(page);
  await page.getByRole('button', { name: 'Top!' }).click();
  await expect(page.getByTestId('diary-status')).toContainText('Tentativo 1: top!');
});

test('the diary page: overview, day note, fix or delete an attempt', async ({ page }) => {
  const { tap } = await openWithMoves(page, 'Lead');
  await startLogging(page);
  const fallOn = async (fx: number, fy: number, reason: string) => {
    await page.getByRole('button', { name: 'Caduto' }).click();
    await tap(fx, fy);
    await page.getByRole('dialog').getByRole('radio', { name: reason }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Salva tentativo' }).click();
  };
  await fallOn(0.6, 0.5, 'Ghisa');
  await fallOn(0.6, 0.5, 'Ghisa');
  await fallOn(0.4, 0.3, 'Testa');

  await page.getByRole('button', { name: 'Apri il diario' }).click();
  await expect(page).toHaveURL(/\/diario$/);
  const overview = page.getByRole('region', { name: 'Panoramica' });
  await expect(overview).toContainText('Diario');
  await expect(page.getByTestId('journal-progress')).toHaveText('mossa 3 di 3');
  await expect(page.getByTestId('journal-status')).toHaveText('In progetto');
  await expect(overview).toContainText('3Tentativi');
  await expect(overview).toContainText('2Mossa critica');
  await expect(overview).toContainText('Motivi: Ghisa 2 · Testa 1');
  await expect(page.getByTestId('journal-picture')).toBeVisible();

  // The page of today: a note, and the attempts to fix.
  const today = page.getByTestId('journal-today');
  await today.getByLabel('Nota della giornata').fill('Roccia fresca, piedi buoni.');
  await today.getByRole('button', { name: /Tentativo 3/ }).click();
  await today.getByRole('radio', { name: 'Presa mancata' }).click();
  await expect(today.getByRole('button', { name: /Tentativo 3/ })).toContainText('caduto sulla mossa 3 · Presa mancata');
  await today.getByLabel('Nota', { exact: true }).fill('mano sx corta');
  await today.getByRole('button', { name: /Tentativo 3/ }).click(); // close it: the note is saved on blur
  await today.getByRole('button', { name: /Tentativo 1/ }).click();
  await today.getByRole('button', { name: 'Elimina tentativo' }).click();
  await expect(overview).toContainText('2Tentativi');
  await expect(overview).toContainText('Motivi: Presa mancata 1 · Ghisa 1');

  // Saved: back on the wall and again on the diary.
  await page.getByRole('button', { name: 'Parete', exact: true }).click();
  await expect(page.getByTestId('canvas').locator('canvas').first()).toBeVisible();
  await page.getByRole('button', { name: 'Diario' }).click();
  await expect(today.getByLabel('Nota della giornata')).toHaveValue('Roccia fresca, piedi buoni.');
  await expect(today).toContainText('mano sx corta');
  await expect(today).toContainText('2 tentativi');

  // A send closes the project.
  await page.getByRole('button', { name: 'Registra tentativi' }).click();
  await page.getByRole('button', { name: 'Catena!' }).click();
  await page.getByRole('button', { name: 'Apri il diario' }).click();
  await expect(page.getByTestId('journal-status')).toContainText('Chiuso il');
});
