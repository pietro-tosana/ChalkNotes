// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const photo = fileURLToPath(new URL('../../public/pwa-192.png', import.meta.url));

// Chromium's fake microphone (a beep) stands in for the phone's.
test.use({
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  permissions: ['microphone'],
});

async function newProject(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByLabel('Route / boulder name').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create and open' }).click();
  await expect(page.getByTestId('canvas').locator('canvas').first()).toBeVisible();
}

test('record a voice note in the diary, play it, keep it in the backup, delete it', async ({ page, browser }, info) => {
  await newProject(page, 'Voce');
  await page.getByRole('button', { name: 'Diary' }).click();
  const today = page.getByTestId('journal-today');
  await today.getByRole('button', { name: 'Record a voice note' }).click();
  const rec = today.getByTestId('voice-recording');
  await expect(rec).toBeVisible();
  await expect(rec.getByTestId('voice-elapsed')).toHaveText('0:01', { timeout: 5000 });
  await rec.getByRole('button', { name: 'Stop and save' }).click();

  const note = today.getByTestId('voice-note');
  await expect(note).toHaveCount(1);
  await expect(note).toContainText('0:01');
  await note.getByRole('button', { name: 'Play voice note' }).click();
  await expect(note.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(note.getByRole('button', { name: 'Play voice note' })).toBeVisible({ timeout: 5000 }); // ended

  // Survives a reload (stored on the device) and the home page tells about it.
  await page.reload();
  await expect(page.getByTestId('journal-today').getByTestId('voice-note')).toHaveCount(1);

  // The backup carries the sound; another device gets it back.
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' }).click();
  await page.getByRole('button', { name: 'More actions for Voce' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Export backup' }).click();
  const sheet = page.getByRole('dialog', { name: 'Export backup' });
  await expect(sheet.getByTestId('export-json-name')).toContainText('.chalknotes.json');
  const [download] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: 'Download' }).click()]);
  const path = info.outputPath('voice.chalknotes.json');
  await download.saveAs(path);
  const file = JSON.parse(await readFile(path, 'utf8'));
  const voice = file.project.sessions[0].voiceNotes[0];
  expect(file.assets[voice.audioId].mime).toMatch(/^audio\//);
  expect(file.assets[voice.audioId].base64.length).toBeGreaterThan(100);
  await sheet.getByRole('button', { name: 'Close' }).click();

  const other = await (await browser.newContext(info.project.use)).newPage();
  await other.goto('/');
  await other.getByTestId('import-input').setInputFiles(path);
  await expect(other.getByTestId('notice')).toContainText('Imported: Voce');
  await other.getByRole('button', { name: 'Diary Voce' }).click();
  const imported = other.getByTestId('voice-note');
  await expect(imported).toHaveCount(1);
  await imported.getByRole('button', { name: 'Play voice note' }).click();
  await expect(imported.getByRole('button', { name: 'Pause' })).toBeVisible();
  await other.context().close();

  // Delete asks once, inline.
  await page.getByRole('button', { name: 'More actions for Voce' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Diary' }).click();
  const row = page.getByTestId('journal-today').getByTestId('voice-note');
  await row.getByRole('button', { name: 'Delete voice note' }).click();
  await row.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByTestId('voice-note')).toHaveCount(0);
});

test('the preview from the ⋯ menu: emoji, photo, back to the drawing', async ({ page }) => {
  await newProject(page, 'Copertina');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' }).click();
  const card = page.getByRole('list', { name: 'My projects' }).getByRole('listitem');

  const edit = async () => {
    await page.getByRole('button', { name: 'More actions for Copertina' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Change preview' }).click();
    return page.getByRole('dialog', { name: 'Change preview' });
  };

  let form = await edit();
  await form.getByRole('radio', { name: 'Emoji' }).click();
  await form.getByRole('radio', { name: '🦎' }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(card.getByTestId('cover-emoji')).toHaveText('🦎');

  form = await edit();
  await form.getByTestId('cover-input').setInputFiles(photo);
  await expect(form.getByTestId('cover-photo')).toBeVisible();
  await form.getByRole('button', { name: 'Save' }).click();
  const img = card.getByTestId('cover-photo');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(192);

  // The diary shows the cover too.
  await page.getByRole('button', { name: 'More actions for Copertina' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Diary' }).click();
  await expect(page.getByRole('button', { name: 'Open the wall' }).getByTestId('cover-photo')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();

  form = await edit();
  await form.getByRole('radio', { name: 'Drawing' }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(card.getByTestId('thumb')).toBeVisible();
  await expect(card.getByTestId('cover-photo')).toHaveCount(0);

  // Editing the details keeps the picture, and the form no longer has it.
  form = await edit();
  await form.getByRole('radio', { name: 'Emoji' }).click();
  await form.getByRole('radio', { name: '🐐' }).click();
  await form.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'More actions for Copertina' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit details' }).click();
  const details = page.getByRole('dialog', { name: 'Edit project' });
  await expect(details.getByTestId('cover-field')).toHaveCount(0);
  await details.getByLabel('Sector (optional)').fill('Parete destra');
  await details.getByRole('button', { name: 'Save' }).click();
  await expect(card.getByTestId('cover-emoji')).toHaveText('🐐');
});
