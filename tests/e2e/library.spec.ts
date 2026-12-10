import { expect, test, type Page } from '@playwright/test';

async function createProject(page: Page, name: string, grade: string) {
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome via / blocco').fill(name);
  await dialog.getByRole('radio', { name: 'Lead' }).click();
  await dialog.getByLabel('Grado').fill(grade);
  await dialog.getByLabel('Falesia').fill('Arco');
  await dialog.getByRole('button', { name: 'Crea e apri' }).click();
}

test('create, persist, edit and delete a project', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Nessun progetto ancora.')).toBeVisible();

  // Name is required.
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Crea e apri' }).click();
  await expect(page.getByText('Il nome è obbligatorio.')).toBeVisible();
  await page.getByRole('button', { name: 'Chiudi' }).first().click();

  await createProject(page, 'Bimbaluna', '7b+');
  await expect(page).toHaveURL(/#\/p\//);
  await expect(page.getByRole('heading', { name: 'Bimbaluna' })).toBeVisible();
  await expect(page.getByText('7b+ · Lead · Arco')).toBeVisible();

  // Persisted across a reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bimbaluna' })).toBeVisible();

  await page.getByRole('button', { name: 'Progetti' }).click();
  const list = page.getByRole('list', { name: 'Progetti' });
  await expect(list.getByText('Bimbaluna')).toBeVisible();

  // Edit.
  await page.getByRole('button', { name: 'Modifica Bimbaluna' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Nome via / blocco')).toHaveValue('Bimbaluna');
  await dialog.getByLabel('Grado').fill('7c');
  await dialog.getByRole('button', { name: 'Salva' }).click();
  await expect(list.getByText('7c', { exact: true })).toBeVisible();

  // Delete needs two taps.
  await page.getByRole('button', { name: 'Modifica Bimbaluna' }).click();
  await dialog.getByRole('button', { name: 'Elimina progetto' }).click();
  await dialog.getByRole('button', { name: 'Tocca di nuovo per eliminare' }).click();
  await expect(page.getByText('Nessun progetto ancora.')).toBeVisible();
});

test('works fully offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  // First visit installs the service worker and precaches the app.
  await expect(page.getByText('Pronta per l’uso offline.')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  // From the next navigation on, the service worker controls the page.
  await page.reload();
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Progetti' })).toBeVisible();

  await createProject(page, 'Offline Crux', '8a');
  await expect(page.getByRole('heading', { name: 'Offline Crux' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Offline Crux' })).toBeVisible();
});

test('every button is at least 44px', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  const sizes = await page.getByRole('button').evaluateAll((els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { label: e.textContent || e.getAttribute('aria-label'), w: r.width, h: r.height };
      }),
  );
  const small = sizes.filter((s) => s.w < 44 || s.h < 44);
  expect(small).toEqual([]);
});
