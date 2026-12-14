import { expect, test } from '@playwright/test';

// A brand-new device: no stored state, so the examples and the tours show up.
test.use({ storageState: { cookies: [], origins: [] } });

test('first start: example projects and a tour per screen, skippable step by step or all at once', async ({ page }) => {
  await page.goto('/');

  // Home tour: the welcome card mentions the examples, Next walks through the steps.
  const tour = page.getByTestId('tour');
  await expect(tour.getByRole('dialog')).toContainText('Welcome to ChalkNotes');
  await expect(tour).toContainText('1 of 4');
  await tour.getByRole('button', { name: 'Next' }).click();
  await expect(tour).toContainText('Pick up where you left off');
  await tour.getByRole('button', { name: 'Skip all' }).click();
  await expect(tour).toHaveCount(0);

  // The boulder is the one to continue; both examples are in My projects.
  await expect(page.getByTestId('continue')).toContainText('Burden of Dreams');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' }).click();
  await expect(tour).toContainText('New project');
  for (let i = 0; i < 3; i++) await tour.getByRole('button', { name: 'Next' }).click();
  await tour.getByRole('button', { name: 'Got it' }).click();
  await expect(tour).toHaveCount(0);
  const list = page.getByRole('list', { name: 'My projects' });
  await expect(list).toContainText('Burden of Dreams');
  await expect(list).toContainText('Cobra Crack');

  // Seen tours do not come back, even after a reload; the examples are not added twice.
  await page.reload();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(tour).toHaveCount(0);

  // Explore puts the two crags on the map.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Explore' }).click();
  await expect(tour).toContainText('Your crags on a map');
  await tour.getByRole('button', { name: 'Skip all' }).click();
  await expect(page.getByRole('button', { name: /The Chief: 1 project/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Finland: 1 project/ })).toBeVisible();

  // The route opens on its wall with its own tour, jams included.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' }).click();
  await list.getByRole('button', { name: /^Cobra Crack 8c/ }).click();
  await expect(page.getByRole('heading', { name: 'Cobra Crack' })).toBeVisible();
  await expect(tour).toContainText('Hands and feet');
  await tour.getByRole('button', { name: 'Skip all' }).click();
  await expect(tour).toHaveCount(0);
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('navigation', { name: 'Playback' })).toBeVisible();
});

test('Profile › Help brings the tours and the examples back', async ({ page }) => {
  await page.goto('/#/profile');
  const tour = page.getByTestId('tour');
  await tour.getByRole('button', { name: 'Skip all' }).click();
  await expect(tour).toHaveCount(0);

  await page.getByRole('button', { name: 'Add the example projects' }).click();
  await expect(page.getByTestId('notice')).toContainText('Burden of Dreams and Cobra Crack');
  await expect(page.getByTestId('profile-stats')).toContainText('4');

  await page.getByRole('button', { name: 'Show the tutorials again' }).click();
  await expect(tour).toContainText('You');
});
