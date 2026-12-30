// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from '@playwright/test';
import { mockMap } from './helpers';

// A brand-new device: no stored state, so the examples and the tours show up.
test.use({ storageState: { cookies: [], origins: [] } });

test('first start: example projects and a tour per screen, skippable step by step or all at once', async ({ page }) => {
  await mockMap(page);
  await page.goto('/');

  // Home tour: the welcome card mentions the examples, Next walks through the steps.
  const tour = page.getByTestId('tour');
  await expect(tour.getByRole('dialog')).toContainText('Welcome to ChalkNotes');
  await expect(tour).toContainText('1 of 4');
  await tour.getByRole('button', { name: 'Next' }).click();
  await expect(tour).toContainText('Pick up where you left off');
  await tour.getByRole('button', { name: 'Skip all' }).click();
  await expect(tour).toHaveCount(0);
  // A new device gets the tours, not the news of a release it never missed.
  await expect(page.getByTestId('whats-new')).toHaveCount(0);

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
  await expect(list).toContainText('Kosterlitz');

  // Seen tours do not come back, even after a reload; the examples are not added twice.
  await page.reload();
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(tour).toHaveCount(0);

  // Explore puts the two crags on the map.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Explore' }).click();
  await expect(tour).toContainText('Community and mine');
  await tour.getByRole('button', { name: 'Skip all' }).click();
  await page.getByRole('radio', { name: 'Mine' }).click();
  const map = page.getByTestId('project-map');
  await expect(map.locator('.chalk-map')).toHaveAttribute('data-ready', 'true');
  await expect(map).toHaveAttribute('data-pins', '3');
  for (const crag of ['The Chief', 'Finland', 'Sergent']) await expect(page.getByRole('button', { name: new RegExp(`^${crag}`) })).toBeVisible();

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
  await expect(page.getByTestId('notice')).toContainText('Burden of Dreams, Cobra Crack and Kosterlitz');
  await expect(page.getByTestId('profile-stats').getByText('6', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Show the tutorials again' }).click();
  await expect(tour).toContainText('You');
});

test('after the update, a device that already has projects gets the examples under them', async ({ page }) => {
  const seen = ['home', 'projects', 'explore', 'profile', 'editor', 'journal'];
  // Before the update: the examples were already dealt with, and the climber makes a project.
  await page.addInitScript((seenTours) => {
    if (!sessionStorage.getItem('started')) {
      sessionStorage.setItem('started', '1');
      localStorage.setItem('chalknotes:onboarding', JSON.stringify({ samples: true, offered: ['burden', 'cobra', 'kosterlitz'], seen: seenTours, news: 'beta-5' }));
    }
  }, seen);
  await page.goto('/#/projects');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /New project/ }).click();
  await page.getByRole('dialog').getByLabel('Route / boulder name').fill('Bimbaluna');
  await page.getByRole('dialog').getByRole('button', { name: 'Create and open' }).click();
  await expect(page.getByRole('heading', { name: 'Bimbaluna' })).toBeVisible();

  // What Beta 2 left on such a device: examples "offered", none added. The next start adds them.
  await page.evaluate((seenTours) => localStorage.setItem('chalknotes:onboarding', JSON.stringify({ samples: true, seen: seenTours, news: 'beta-5' })), seen);
  await page.goto('/');
  await page.reload();
  await expect(page.getByTestId('continue')).toContainText('Bimbaluna');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' }).click();
  const items = page.getByRole('list', { name: 'My projects' }).getByRole('listitem');
  await expect(items).toHaveCount(4);
  await expect(items.first()).toContainText('Bimbaluna');

  // Only once.
  await page.reload();
  await expect(items).toHaveCount(4);
});

test('after the update, a climber of an earlier release reads what is new once', async ({ page }) => {
  // A Beta 4 device: tours seen, examples offered, the news of Beta 4 already closed.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('started')) {
      sessionStorage.setItem('started', '1');
      const seen = ['home', 'projects', 'explore', 'profile', 'editor', 'journal'];
      localStorage.setItem('chalknotes:onboarding', JSON.stringify({ samples: true, offered: ['burden', 'cobra', 'kosterlitz'], seen, news: 'beta-4' }));
    }
  });
  await page.goto('/');
  const sheet = page.getByRole('dialog', { name: 'What’s new in Beta 5' });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('Thank you for getting us here');
  await expect(sheet).toContainText('The community is open');
  await expect(sheet).toContainText('A beta in a link');
  await expect(sheet.getByRole('link', { name: 'Write to Pietro' })).toHaveAttribute('href', /^mailto:feedback@example\.org\?subject=ChalkNotes%20Beta%205/);
  await sheet.getByRole('button', { name: 'Let’s climb' }).click();
  await expect(sheet).toHaveCount(0);

  // Only once, on every tab.
  await page.reload();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'My projects' }).click();
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeVisible();
  await expect(page.getByTestId('whats-new')).toHaveCount(0);
});
