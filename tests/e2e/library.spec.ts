// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const icon = fileURLToPath(new URL('../../public/pwa-512.png', import.meta.url));

async function createProject(page: Page, name: string, grade: string) {
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Route / boulder name').fill(name);
  await dialog.getByRole('radio', { name: 'Lead' }).click();
  await dialog.getByLabel('Grade').selectOption(grade);
  await dialog.getByLabel('Area', { exact: true }).fill('Arco');
  await dialog.getByLabel('Crag', { exact: true }).fill('Massone');
  await dialog.getByRole('button', { name: 'Create and open' }).click();
}

test('create, persist, edit and delete a project', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('No projects yet.')).toBeVisible();

  // Name is required.
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create and open' }).click();
  await expect(page.getByText('A name is required.')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).first().click();

  await createProject(page, 'Bimbaluna', '7b+');
  await expect(page).toHaveURL(/#\/p\//);
  await expect(page.getByRole('heading', { name: 'Bimbaluna' })).toBeVisible();
  await expect(page.getByText('7b+', { exact: true })).toBeVisible();
  await expect(page.getByText('Lead · Arco · Massone')).toBeVisible();

  // Persisted across a reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bimbaluna' })).toBeVisible();

  // Back lands on the tab the project was opened from.
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByTestId('continue')).toContainText('Bimbaluna');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' }).click();
  const list = page.getByRole('list', { name: 'My projects' });
  await expect(list.getByText('Bimbaluna')).toBeVisible();

  // Edit from the ⋯ menu.
  await page.getByRole('button', { name: 'More actions for Bimbaluna' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit details' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Route / boulder name')).toHaveValue('Bimbaluna');
  await dialog.getByLabel('Grade').selectOption('7c');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(list.getByText('7c', { exact: true })).toBeVisible();

  // Duplicate: same beta, new project, the diary stays with the original.
  await page.getByRole('button', { name: 'More actions for Bimbaluna' }).click();
  await dialog.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.getByTestId('notice')).toContainText('Created: Bimbaluna (copy)');
  await expect(list.getByRole('listitem')).toHaveCount(2);

  // Filters: by place and by status.
  await page.getByRole('group', { name: 'Filters' }).getByRole('button', { name: 'Sent' }).click();
  await expect(page.getByText('No projects match these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);

  // Delete asks for a confirmation.
  for (const name of ['Bimbaluna (copy)', 'Bimbaluna']) {
    await page.getByRole('button', { name: `More actions for ${name}`, exact: true }).click();
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toContainText('Delete this project?');
    await dialog.getByRole('button', { name: 'Delete forever' }).click();
  }
  await expect(page.getByText('No projects yet.')).toBeVisible();
});

test('the tabs: home, explore by place, profile', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Bimbaluna', '7b+');
  await page.getByRole('button', { name: 'Back' }).click();
  const tabs = page.getByRole('navigation', { name: 'Sections' });
  await expect(tabs.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');

  await tabs.getByRole('button', { name: 'Explore' }).click();
  await page.getByRole('radio', { name: 'Mine' }).click();
  await expect(page).toHaveURL(/#\/explore$/);
  await page.getByRole('list', { name: 'Arco' }).getByRole('button', { name: /Massone/ }).click();
  await expect(page).toHaveURL(/#\/projects$/);
  const filters = page.getByRole('group', { name: 'Filters' });
  await expect(filters.getByRole('button', { name: 'Arco' })).toHaveAttribute('aria-pressed', 'true');
  await expect(filters.getByRole('button', { name: 'Massone' })).toHaveAttribute('aria-pressed', 'true');

  await tabs.getByRole('button', { name: 'Profile' }).click();
  await page.getByLabel('Your name').fill('Pietro');
  await expect(page.getByTestId('profile-stats')).toContainText('1Projects');
  await tabs.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByRole('heading', { name: 'Hi Pietro' })).toBeVisible();
});

test('grade from the scale of the style, area and crag as tags', async ({ page }) => {
  await page.goto('/');
  await createProject(page, 'Bimbaluna', '7b+');
  await page.getByRole('button', { name: 'Back' }).click();

  // The + of Home opens the same sheet as the + of My projects: new project or import.
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Add a project' }).getByRole('button', { name: /Import/ })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /New project/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Route / boulder name').fill('Le Toit');
  // Boulder (the default) uses the Fontainebleau scale.
  const grade = dialog.getByLabel('Grade');
  await expect(grade.locator('option', { hasText: /^7A\+$/ })).toHaveCount(1);
  await expect(grade.locator('option', { hasText: /^7b\+$/ })).toHaveCount(0);
  await grade.selectOption('7A+');
  // Switching to lead clears a grade that does not exist on the French scale.
  await dialog.getByRole('radio', { name: 'Lead' }).click();
  await expect(grade).toHaveValue('');
  await dialog.getByRole('radio', { name: 'Boulder' }).click();
  await grade.selectOption('7A+');

  // Tags already used are one tap away; typing another case reuses the same tag.
  await dialog.getByRole('group', { name: 'Crag: tags used' }).getByRole('button', { name: 'Massone' }).click();
  await expect(dialog.getByLabel('Crag', { exact: true })).toHaveValue('Massone');
  await dialog.getByLabel('Area', { exact: true }).fill('arco');
  await dialog.getByRole('button', { name: 'Create and open' }).click();
  await expect(page).toHaveURL(/#\/p\//);
  await expect(page.getByText('7A+', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Boulder · \w+ · Massone$/)).toBeVisible();

  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' }).click();
  const filters = page.getByRole('group', { name: 'Filters' });
  await expect(filters.getByRole('button', { name: 'Arco' })).toHaveCount(1);
  await filters.getByRole('button', { name: 'Arco' }).click();
  await expect(page.getByRole('list', { name: 'My projects' }).getByRole('listitem')).toHaveCount(2);
});

test('works fully offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  // First visit installs the service worker and precaches the app.
  await expect(page.getByText('Ready to work offline.')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  // From the next navigation on, the service worker controls the page.
  await page.reload();
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();

  await createProject(page, 'Offline Crux', '8a');
  await expect(page.getByRole('heading', { name: 'Offline Crux' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Offline Crux' })).toBeVisible();
});

test('every button is at least 44px', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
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

test('English by default, language picked in Profile and kept after a reload', async ({ page }) => {
  await page.goto('/#/profile');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const language = page.getByRole('combobox', { name: 'Language' });
  await expect(language).toHaveValue('en');

  await language.selectOption('Italiano');
  const tabs = page.getByRole('navigation', { name: 'Sezioni' });
  await expect(tabs.getByRole('button', { name: 'Profilo' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');

  await page.reload();
  await expect(tabs.getByRole('button', { name: 'I miei progetti' })).toBeVisible();

  await expect(page.getByRole('combobox', { name: 'Lingua' })).toHaveValue('it');
  await page.getByRole('combobox', { name: 'Lingua' }).selectOption('Français');
  await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Mes projets' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Langue' }).selectOption('Español');
  await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Mis proyectos' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Idioma' }).selectOption('English');
  await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' })).toBeVisible();
});

test('settings in Profile: dark mode, arrows and hand colours are kept after a reload', async ({ page }) => {
  await page.goto('/#/profile');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  // Out of the box the theme is the phone's, also when it changes while the app is open.
  const theme = page.getByRole('radiogroup', { name: 'Theme' });
  await expect(theme.getByRole('radio', { name: 'Automatic' })).toHaveAttribute('aria-checked', 'true');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await theme.getByRole('radio', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'light' });
  await theme.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  const arrows = page.getByRole('switch', { name: 'Arrows between moves' });
  await expect(arrows).not.toBeChecked();
  await arrows.click();
  await expect(arrows).toBeChecked();

  // Picking the right side's colour for the left hand swaps the two sides.
  await page.getByRole('radiogroup', { name: 'Left hand and foot' }).getByRole('radio', { name: 'Orange' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Right hand and foot' }).getByRole('radio', { name: 'Blue' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radiogroup', { name: 'Right hand and foot' }).getByRole('radio', { name: 'Green' }).click();

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('switch', { name: 'Arrows between moves' })).toBeChecked();
  await expect(page.getByRole('radiogroup', { name: 'Left hand and foot' }).getByRole('radio', { name: 'Orange' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radiogroup', { name: 'Right hand and foot' }).getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true');
  const limbL = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-limb-l').trim());
  expect(limbL).toBe('#f08c3e'); // orange, lifted for the dark theme

  // The public profile is offered, never made by itself.
  await expect(page.getByRole('button', { name: 'Choose a username' })).toBeVisible();
});

test('Profile shows the release, and the feedback form sends the message with version and phone', async ({ page }) => {
  let sent: Record<string, string> | undefined;
  await page.route('https://api.web3forms.com/**', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ json: { success: true, message: 'Email sent successfully!' } });
  });
  await page.goto('/#/profile');
  await expect(page.getByTestId('build-id')).toContainText('Version Beta 4');

  await page.getByRole('button', { name: 'Send feedback' }).click();
  const sheet = page.getByRole('dialog', { name: 'Send feedback' });
  const send = sheet.getByRole('button', { name: 'Send feedback' });
  await expect(send).toBeDisabled();
  await sheet.getByRole('radio', { name: 'Idea' }).click();
  await sheet.getByLabel('Your message').fill('A button to share the beta with a friend');
  await sheet.getByLabel('Your name or email (optional)').fill('Anna');
  await expect(sheet.getByRole('link', { name: /Send it as an email/ })).toHaveAttribute('href', /^mailto:feedback@example\.org\?subject=/);
  await send.click();
  await expect(sheet.getByRole('status')).toHaveText('Thank you! Your message has arrived.');
  expect(sent).toMatchObject({ kind: 'idea', from: 'Anna', message: 'A button to share the beta with a friend', version: expect.stringContaining('Beta 4') });
  expect(sent?.device).toContain('Screen ');
  expect(sent?.subject).toContain('ChalkNotes Beta 4');
  expect(sent?.access_key).toBe('test-key');
});

test('a feedback that cannot be sent says so and keeps the text', async ({ page }) => {
  await page.route('https://api.web3forms.com/**', (route) => route.abort());
  await page.goto('/#/profile');
  await page.getByRole('button', { name: 'Send feedback' }).click();
  const sheet = page.getByRole('dialog', { name: 'Send feedback' });
  await sheet.getByLabel('Your message').fill('The map is empty');
  await sheet.getByRole('button', { name: 'Send feedback' }).click();
  await expect(sheet.getByRole('alert')).toContainText('could not be sent');
  await expect(sheet.getByLabel('Your message')).toHaveValue('The map is empty');
});

test('a profile photo: picked in Profile, kept after a reload, opened large, then removed', async ({ page }) => {
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-photo')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add a profile photo' })).toBeVisible();

  await page.getByTestId('profile-photo-input').setInputFiles(icon);
  const photo = page.getByTestId('profile-photo');
  await expect(photo).toBeVisible();
  // The centred square, never enlarged: the icon is smaller than the stored side.
  expect(await photo.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([512, 512]);

  await page.reload();
  await expect(page.getByTestId('profile-photo')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Change photo' })).toBeVisible();

  // A tap on the photo shows it alone, as wide as the screen; a tap anywhere or Escape closes it.
  const view = page.getByRole('button', { name: 'View profile photo' });
  const viewer = page.getByRole('dialog', { name: 'Profile photo' });
  await view.click();
  const large = await viewer.getByTestId('profile-photo-large').boundingBox();
  expect(large!.width).toBe(page.viewportSize()!.width);
  expect((await viewer.innerText()).trim()).toBe('');
  await page.mouse.click(20, 20);
  await expect(viewer).toHaveCount(0);
  await view.click();
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByTestId('profile-photo')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add a profile photo' })).toBeVisible();
});
