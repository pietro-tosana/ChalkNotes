import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const photo = fileURLToPath(new URL('../../public/pwa-192.png', import.meta.url));

async function openNewProject(page: Page, name = 'Crux test') {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  await page.getByRole('dialog').getByLabel('Nome via / blocco').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Crea e apri' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  return canvas;
}

test('blueprint pattern, undo/redo and persistence', async ({ page }) => {
  const canvas = await openNewProject(page);
  await expect(canvas).toHaveAttribute('data-mode', 'blueprint');
  await expect(canvas).toHaveAttribute('data-pattern', 'grid');

  await page.getByRole('button', { name: 'Sfondo' }).click();
  await page.getByRole('radio', { name: 'Punti' }).click();
  await expect(canvas).toHaveAttribute('data-pattern', 'dots');
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();

  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(canvas).toHaveAttribute('data-pattern', 'grid');
  await page.getByRole('button', { name: 'Ripeti' }).click();
  await expect(canvas).toHaveAttribute('data-pattern', 'dots');

  // Autosave is debounced: wait for it, then reload.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('canvas')).toHaveAttribute('data-pattern', 'dots');
});

test('import a photo, adjust it, switch back to blueprint', async ({ page }) => {
  const canvas = await openNewProject(page);
  await page.getByRole('button', { name: 'Sfondo' }).click();
  await page.getByTestId('photo-input').setInputFiles(photo);
  await expect(canvas).toHaveAttribute('data-mode', 'photo');
  // The empty project takes the square photo's ratio.
  await expect(canvas).toHaveAttribute('data-ratio', '1.0000');

  const bw = page.getByRole('switch', { name: 'Bianco e nero' });
  await expect(bw).toBeChecked();
  await bw.uncheck();
  await expect(bw).not.toBeChecked();

  await page.getByRole('radio', { name: 'Blueprint' }).click();
  await expect(canvas).toHaveAttribute('data-mode', 'blueprint');
  await page.getByRole('radio', { name: 'Foto' }).click();
  await expect(canvas).toHaveAttribute('data-mode', 'photo');
  await expect(page.getByRole('switch', { name: 'Bianco e nero' })).not.toBeChecked();

  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('canvas')).toHaveAttribute('data-mode', 'photo');
});

test('wheel zoom changes the view and "Adatta" restores it', async ({ page }) => {
  const canvas = await openNewProject(page);
  const fit = await canvas.getAttribute('data-scale');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  await expect(canvas).not.toHaveAttribute('data-scale', fit!);
  expect(Number(await canvas.getAttribute('data-scale'))).toBeGreaterThan(Number(fit));
  await page.getByRole('button', { name: 'Adatta' }).click();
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
  await page.getByRole('button', { name: 'Sfondo' }).click();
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

test('extend the blueprint sheet, and undo it', async ({ page }) => {
  const canvas = await openNewProject(page);
  await expect(canvas).toHaveAttribute('data-ratio', '0.7500');
  await page.getByRole('button', { name: 'Sfondo' }).click();
  await page.getByRole('button', { name: 'Estendi sopra' }).click();
  // 1000 × 1333 + 15 cells of 50 → 1000 × 2083.
  await expect(canvas).toHaveAttribute('data-ratio', '0.4800');
  await page.getByRole('button', { name: 'Estendi a destra' }).click();
  await expect(canvas).toHaveAttribute('data-ratio', '0.7200');
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();
  await page.getByRole('button', { name: 'Annulla' }).click();
  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(canvas).toHaveAttribute('data-ratio', '0.7500');
});

test('the style choice has no multi-pitch', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  const styles = page.getByRole('dialog').getByRole('radiogroup', { name: 'Stile' }).getByRole('radio');
  await expect(styles).toHaveText(['Boulder', 'Lead']);
});
