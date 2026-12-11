import { expect, test, type Page } from '@playwright/test';

async function createProject(page: Page, name: string, grade: string) {
  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome via / blocco').fill(name);
  await dialog.getByRole('radio', { name: 'Lead' }).click();
  await dialog.getByLabel('Grado').selectOption(grade);
  await dialog.getByLabel('Area', { exact: true }).fill('Arco');
  await dialog.getByLabel('Falesia', { exact: true }).fill('Massone');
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
  await expect(page.getByText('7b+ · Lead · Massone')).toBeVisible();

  // Persisted across a reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bimbaluna' })).toBeVisible();

  // Back lands on the tab the project was opened from.
  await page.getByRole('button', { name: 'Indietro' }).click();
  await expect(page.getByTestId('continue')).toContainText('Bimbaluna');
  await page.getByRole('navigation', { name: 'Sezioni' }).getByRole('button', { name: 'I miei progetti' }).click();
  const list = page.getByRole('list', { name: 'I miei progetti' });
  await expect(list.getByText('Bimbaluna')).toBeVisible();

  // Edit from the ⋯ menu.
  await page.getByRole('button', { name: 'Altre azioni per Bimbaluna' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Modifica dettagli' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Nome via / blocco')).toHaveValue('Bimbaluna');
  await dialog.getByLabel('Grado').selectOption('7c');
  await dialog.getByRole('button', { name: 'Salva' }).click();
  await expect(list.getByText('7c', { exact: true })).toBeVisible();

  // Duplicate: same beta, new project, the diary stays with the original.
  await page.getByRole('button', { name: 'Altre azioni per Bimbaluna' }).click();
  await dialog.getByRole('button', { name: 'Duplica' }).click();
  await expect(page.getByTestId('notice')).toContainText('Creato: Bimbaluna (copia)');
  await expect(list.getByRole('listitem')).toHaveCount(2);

  // Filters: by place and by status.
  await page.getByRole('group', { name: 'Filtri' }).getByRole('button', { name: 'Chiusi' }).click();
  await expect(page.getByText('Nessun progetto con questi filtri.')).toBeVisible();
  await page.getByRole('button', { name: 'Togli i filtri' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);

  // Delete asks for a confirmation.
  for (const name of ['Bimbaluna (copia)', 'Bimbaluna']) {
    await page.getByRole('button', { name: `Altre azioni per ${name}`, exact: true }).click();
    await dialog.getByRole('button', { name: 'Elimina' }).click();
    await expect(dialog).toContainText('Eliminare il progetto?');
    await dialog.getByRole('button', { name: 'Elimina per sempre' }).click();
  }
  await expect(page.getByText('Nessun progetto ancora.')).toBeVisible();
});

test('the tabs: home, explore by place, profile', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Bimbaluna', '7b+');
  await page.getByRole('button', { name: 'Indietro' }).click();
  const tabs = page.getByRole('navigation', { name: 'Sezioni' });
  await expect(tabs.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');

  await tabs.getByRole('button', { name: 'Esplora' }).click();
  await expect(page).toHaveURL(/#\/esplora$/);
  await page.getByRole('list', { name: 'Arco' }).getByRole('button', { name: /Massone/ }).click();
  await expect(page).toHaveURL(/#\/progetti$/);
  const filters = page.getByRole('group', { name: 'Filtri' });
  await expect(filters.getByRole('button', { name: 'Arco' })).toHaveAttribute('aria-pressed', 'true');
  await expect(filters.getByRole('button', { name: 'Massone' })).toHaveAttribute('aria-pressed', 'true');

  await tabs.getByRole('button', { name: 'Profilo' }).click();
  await page.getByLabel('Il tuo nome').fill('Pietro');
  await expect(page.getByTestId('profile-stats')).toContainText('1Progetti');
  await tabs.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByRole('heading', { name: 'Ciao Pietro' })).toBeVisible();
});

test('grade from the scale of the style, area and crag as tags', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Bimbaluna', '7b+');
  await page.getByRole('button', { name: 'Indietro' }).click();

  await page.getByRole('button', { name: 'Nuovo progetto' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome via / blocco').fill('Le Toit');
  // Boulder (the default) uses the Fontainebleau scale.
  const grade = dialog.getByLabel('Grado');
  await expect(grade.locator('option', { hasText: /^7A\+$/ })).toHaveCount(1);
  await expect(grade.locator('option', { hasText: /^7b\+$/ })).toHaveCount(0);
  await grade.selectOption('7A+');
  // Switching to lead clears a grade that does not exist on the French scale.
  await dialog.getByRole('radio', { name: 'Lead' }).click();
  await expect(grade).toHaveValue('');
  await dialog.getByRole('radio', { name: 'Boulder' }).click();
  await grade.selectOption('7A+');

  // Tags already used are one tap away; typing another case reuses the same tag.
  await dialog.getByRole('group', { name: 'Falesia: tag usati' }).getByRole('button', { name: 'Massone' }).click();
  await expect(dialog.getByLabel('Falesia', { exact: true })).toHaveValue('Massone');
  await dialog.getByLabel('Area', { exact: true }).fill('arco');
  await dialog.getByRole('button', { name: 'Crea e apri' }).click();
  await expect(page.getByText('7A+ · Boulder · Massone')).toBeVisible();

  await page.getByRole('button', { name: 'Indietro' }).click();
  await page.getByRole('navigation', { name: 'Sezioni' }).getByRole('button', { name: 'I miei progetti' }).click();
  const filters = page.getByRole('group', { name: 'Filtri' });
  await expect(filters.getByRole('button', { name: 'Arco' })).toHaveCount(1);
  await filters.getByRole('button', { name: 'Arco' }).click();
  await expect(page.getByRole('list', { name: 'I miei progetti' }).getByRole('listitem')).toHaveCount(2);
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
  await expect(page.getByRole('navigation', { name: 'Sezioni' })).toBeVisible();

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
