import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { openTools } from './helpers';

const photo = fileURLToPath(new URL('../../public/pwa-192.png', import.meta.url));

async function exportBackup(page: Page, path: string) {
  await page.getByRole('button', { name: 'Esporta' }).click();
  const sheet = page.getByRole('dialog', { name: 'Esporta il progetto' });
  const section = sheet.getByRole('region', { name: 'Backup completo (JSON)' });
  await expect(section.getByTestId('export-json-name')).toContainText('.chalknotes.json');
  const [download] = await Promise.all([page.waitForEvent('download'), section.getByRole('button', { name: 'Scarica' }).click()]);
  await download.saveAs(path);
  await sheet.getByRole('button', { name: 'Chiudi' }).click();
  return download.suggestedFilename();
}

test('export a backup with its photo and import it back', async ({ page, browser }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  await page.getByRole('dialog').getByLabel('Nome via / blocco').fill('Bimbaluna');
  await page.getByRole('dialog').getByRole('radio', { name: 'Lead' }).click();
  await page.getByRole('dialog').getByLabel('Grado').selectOption('7b+');
  await page.getByRole('dialog').getByRole('button', { name: 'Crea e apri' }).click();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();

  await openTools(page);
  await page.getByRole('button', { name: 'Sfondo' }).click();
  await page.getByTestId('photo-input').setInputFiles(photo);
  await expect(canvas).toHaveAttribute('data-mode', 'photo');
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();
  const box = (await canvas.boundingBox())!;
  await page.getByRole('button', { name: 'Mano SX' }).click();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect(canvas).toHaveAttribute('data-nodes', '1');

  // Export right after editing: pending changes are flushed into the file.
  const path = info.outputPath('backup.chalknotes.json');
  expect(await exportBackup(page, path)).toMatch(/^bimbaluna-7b-\d{4}-\d{2}-\d{2}\.chalknotes\.json$/);
  const file = JSON.parse(await readFile(path, 'utf8'));
  expect(file.format).toBe('chalknotes');
  expect(file.project.betas[0].nodes).toHaveLength(1);
  expect(Object.keys(file.assets)).toEqual([file.project.background.photo.imageId]);

  // Same device: the project already exists → keep both.
  await page.getByRole('button', { name: 'Indietro' }).click();
  await page.getByRole('navigation', { name: 'Sezioni' }).getByRole('button', { name: 'I miei progetti' }).click();
  const list = page.getByRole('list', { name: 'I miei progetti' });
  await page.getByTestId('import-input').setInputFiles(path);
  const conflict = page.getByRole('dialog', { name: 'Progetto già presente' });
  await expect(conflict).toContainText('«Bimbaluna» è già tra i tuoi progetti.');
  await conflict.getByRole('button', { name: 'Tieni entrambi' }).click();
  await expect(page.getByTestId('notice')).toContainText('Importato: Bimbaluna (copia)');
  await expect(list.getByRole('listitem')).toHaveCount(2);

  // …or replace: still two projects.
  await page.getByTestId('import-input').setInputFiles(path);
  await conflict.getByRole('button', { name: 'Sostituisci' }).click();
  await expect(page.getByTestId('notice')).toContainText('Importato: Bimbaluna');
  await expect(list.getByRole('listitem')).toHaveCount(2);

  // The copy opens with its photo and its node.
  await list.getByText('Bimbaluna (copia)').click();
  await expect(canvas).toHaveAttribute('data-mode', 'photo');
  await expect(canvas).toHaveAttribute('data-nodes', '1');

  // Another device (fresh storage): imported as is, no question asked.
  const other = await (await browser.newContext(info.project.use)).newPage();
  await other.goto('/');
  await expect(other.getByText('Nessun progetto ancora.')).toBeVisible();
  await other.getByTestId('import-input').setInputFiles(path);
  await expect(other.getByTestId('notice')).toContainText('Importato: Bimbaluna');
  await other.getByRole('navigation', { name: 'Sezioni' }).getByRole('button', { name: 'I miei progetti' }).click();
  await other.getByRole('list', { name: 'I miei progetti' }).getByText('Bimbaluna').click();
  await expect(other.getByTestId('canvas')).toHaveAttribute('data-mode', 'photo');
  await expect(other.getByTestId('canvas')).toHaveAttribute('data-nodes', '1');
  await other.context().close();
});

test('export from the ⋯ menu of a project', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  await page.getByRole('dialog').getByLabel('Nome via / blocco').fill('Menu');
  await page.getByRole('dialog').getByRole('button', { name: 'Crea e apri' }).click();
  await expect(page.getByTestId('canvas').locator('canvas').first()).toBeVisible();
  await page.getByRole('button', { name: 'Indietro' }).click();

  await page.getByRole('button', { name: 'Altre azioni per Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Esporta backup' }).click();
  const sheet = page.getByRole('dialog', { name: 'Esporta backup' });
  await expect(sheet.getByTestId('export-json-name')).toContainText('.chalknotes.json');
  await expect(sheet.getByRole('region', { name: 'Immagine (PNG)' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Chiudi' }).click();

  await page.getByRole('button', { name: 'Altre azioni per Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Condividi immagine' }).click();
  await expect(page.getByRole('dialog', { name: 'Condividi immagine' }).getByTestId('export-png-name')).toContainText('menu-');
});

test('a file that is not a backup shows a clear error', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('import-input').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.getByRole('alert')).toContainText('Questo non è un file di backup di ChalkNotes.');
  await page.getByTestId('import-input').setInputFiles({ name: 'y.json', mimeType: 'application/json', buffer: Buffer.from('not json') });
  await expect(page.getByRole('alert')).toContainText('non è leggibile');
});

test('export the wall as PNG, and the library shows a preview', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  await page.getByRole('dialog').getByLabel('Nome via / blocco').fill('Anteprima');
  await page.getByRole('dialog').getByRole('button', { name: 'Crea e apri' }).click();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await page.getByRole('button', { name: 'Mano DX' }).click();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.4);
  await expect(canvas).toHaveAttribute('data-nodes', '1');

  await page.getByRole('button', { name: 'Esporta' }).click();
  const section = page.getByRole('region', { name: 'Immagine (PNG)' });
  await expect(section.getByTestId('export-png-name')).toContainText('anteprima-');
  const [download] = await Promise.all([page.waitForEvent('download'), section.getByRole('button', { name: 'Scarica' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  const png = await readFile((await download.path())!);
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  // Whole wall (3:4 portrait) at 1800 px wide, plus the caption.
  expect(png.readUInt32BE(16)).toBe(1800);
  expect(png.readUInt32BE(20)).toBeGreaterThan(2400);
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();

  await page.getByRole('button', { name: 'Indietro' }).click();
  await page.getByRole('navigation', { name: 'Sezioni' }).getByRole('button', { name: 'I miei progetti' }).click();
  const thumb = page.getByRole('list', { name: 'I miei progetti' }).getByTestId('thumb');
  await expect(thumb).toBeVisible();
  await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(100);
});
