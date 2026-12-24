// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test, type Page } from '@playwright/test';

async function openWithMoves(page: Page, style: 'Boulder' | 'Lead', another = false) {
  await page.goto('/');
  // With a project in the library, a new one starts from the + button.
  if (another) await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: /New project/ }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Route / boulder name').fill('Diary');
  await form.getByRole('radio', { name: style }).click();
  await form.getByRole('button', { name: 'Create and open' }).click();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const tap = (fx: number, fy: number) => page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  for (const [limb, x, y] of [
    ['Left hand', 0.3, 0.7],
    ['Right hand', 0.6, 0.5],
    ['Left hand', 0.4, 0.3],
  ] as const) {
    await page.getByRole('button', { name: limb }).click();
    await tap(x, y);
    await page.getByRole('button', { name: 'Deselect' }).click();
    await page.getByRole('button', { name: limb }).click(); // disarm
  }
  await expect(canvas).toHaveAttribute('data-nodes', '3');
  return { canvas, tap };
}

/** Editor → diary page → back on the wall in logging mode. */
async function startLogging(page: Page) {
  await page.getByRole('button', { name: 'Diary' }).click();
  await page.getByRole('button', { name: 'Log attempts' }).click();
  await expect(page.getByTestId('diary-status')).toBeVisible();
}

test('log a fall on a hold and a send, then undo one', async ({ page }) => {
  const { canvas, tap } = await openWithMoves(page, 'Lead');
  const status = page.getByTestId('diary-status');

  await startLogging(page);
  await expect(status).toContainText('no attempts');
  await expect(page.getByRole('button', { name: 'Left hand' })).toHaveCount(0);

  // Fall: pick the hold on the wall, then the reason.
  await page.getByRole('button', { name: 'Fell' }).click();
  await expect(canvas).toHaveAttribute('data-diary', 'pick');
  await expect(status).toContainText('Tap the hold where you fell');
  await tap(0.9, 0.1); // empty spot: still waiting, nothing placed
  await expect(canvas).toHaveAttribute('data-diary', 'pick');
  await expect(canvas).toHaveAttribute('data-nodes', '3');
  await tap(0.6, 0.5);
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('Fell on move 2');
  await sheet.getByRole('checkbox', { name: 'Foot slipped' }).click();
  await sheet.getByLabel('Note').fill('high foot');
  await sheet.getByRole('button', { name: 'Save attempt' }).click();
  await expect(status).toContainText('1 attempt');
  await expect(status).toContainText('Attempt 1: fell on move 2 · Foot slipped');

  // Fall without a hold: the move comes from the stepper.
  await page.getByRole('button', { name: 'Fell' }).click();
  await page.getByRole('button', { name: 'No hold' }).click();
  await sheet.getByRole('button', { name: 'Increase' }).click();
  await sheet.getByRole('button', { name: 'Increase' }).click();
  await sheet.getByRole('button', { name: 'Increase' }).click();
  await expect(sheet).toContainText('Fell on move 3');
  await sheet.getByRole('button', { name: 'Save attempt' }).click();
  await expect(status).toContainText('Attempt 2: fell on move 3');

  // Send: one tap.
  await page.getByRole('button', { name: 'Sent!' }).click();
  await expect(status).toContainText('3 attempts');
  await expect(status).toContainText('Attempt 3: sent!');

  // Undo takes back the last attempt.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(status).toContainText('2 attempts');

  // It is saved: still there after a reload.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(status).toContainText('2 attempts');

  await page.getByRole('button', { name: 'Exit the log' }).click();
  await expect(page.getByRole('button', { name: 'Left hand' })).toBeVisible();
});

test('a boulder is sent with Top', async ({ page }) => {
  await openWithMoves(page, 'Boulder');
  await startLogging(page);
  await page.getByRole('button', { name: 'Topped!' }).click();
  await expect(page.getByTestId('diary-status')).toContainText('Attempt 1: topped!');
});

test('wall and diary are two sides of a sheet: it turns both ways, not with reduced motion', async ({ page }) => {
  // Every value `data-flip` takes, i.e. every turn of the sheet.
  await page.addInitScript(() => {
    const turns: string[] = [];
    Object.assign(window, { turns });
    new MutationObserver(() => {
      const side = document.documentElement.dataset.flip;
      if (side) turns.push(side);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-flip'] });
  });
  const turns = () => page.evaluate(() => (window as unknown as { turns: string[] }).turns);
  await openWithMoves(page, 'Boulder');
  // The button to the other side, named after it, in the same spot (top right) on both.
  const turn = page.locator('[data-turn]');
  const spot = async () => {
    const b = (await turn.boundingBox())!;
    return { top: b.y, right: b.x + b.width, height: b.height };
  };
  await expect(turn).toHaveText('Diary');
  const onWall = await spot();

  await page.getByRole('button', { name: 'Diary' }).click();
  await expect(page).toHaveURL(/\/diary$/);
  await expect(page.locator('html')).not.toHaveAttribute('data-flip');
  await expect(turn).toHaveText('Wall');
  expect(await spot()).toEqual(onWall);
  await page.getByRole('button', { name: 'Wall', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Diary' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-flip');
  expect(await turns()).toEqual(['diary', 'wall']);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Diary' }).click();
  await expect(page).toHaveURL(/\/diary$/);
  expect(await turns()).toHaveLength(2);
});

test('the diary page: overview, day note, fix or delete an attempt', async ({ page }) => {
  const { tap } = await openWithMoves(page, 'Lead');
  await startLogging(page);
  const fallOn = async (fx: number, fy: number, reason: string) => {
    await page.getByRole('button', { name: 'Fell' }).click();
    await tap(fx, fy);
    await page.getByRole('dialog').getByRole('checkbox', { name: reason }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Save attempt' }).click();
  };
  await fallOn(0.6, 0.5, 'Pumped');
  await fallOn(0.6, 0.5, 'Pumped');
  await fallOn(0.4, 0.3, 'Head game');

  await page.getByRole('button', { name: 'Open the diary' }).click();
  await expect(page).toHaveURL(/\/diary$/);
  const overview = page.getByRole('region', { name: 'Overview' });
  await expect(overview).toContainText('Diary');
  await expect(page.getByTestId('journal-progress')).toHaveText('move 3 of 3');
  await expect(page.getByTestId('journal-status')).toHaveText('Projecting');
  await expect(overview).toContainText('3Attempts');
  await expect(overview).toContainText('2Crux move');
  await expect(overview).toContainText('Reasons: Pumped 2 · Head game 1');
  await expect(page.getByTestId('journal-picture')).toBeVisible();

  // The page of today: a note, and the attempts to fix.
  const today = page.getByTestId('journal-today');
  await today.getByLabel('Day note').fill('Cold rock, good feet.');
  await today.getByRole('button', { name: /Attempt 3/ }).click();
  await today.getByRole('checkbox', { name: 'Missed the hold' }).click();
  await expect(today.getByRole('button', { name: /Attempt 3/ })).toContainText('fell on move 3 · Missed the hold + Head game');
  await today.getByLabel('Note', { exact: true }).fill('left hand too short');
  await today.getByRole('button', { name: /Attempt 3/ }).click(); // close it: the note is saved on blur
  await today.getByRole('button', { name: /Attempt 1/ }).click();
  await today.getByRole('button', { name: 'Delete attempt' }).click();
  await expect(overview).toContainText('2Attempts');
  await expect(overview).toContainText('Reasons: Missed the hold 1 · Pumped 1 · Head game 1');

  // Saved: back on the wall and again on the diary.
  await page.getByRole('button', { name: 'Wall', exact: true }).click();
  await expect(page.getByTestId('canvas').locator('canvas').first()).toBeVisible();
  await page.getByRole('button', { name: 'Diary' }).click();
  await expect(today.getByLabel('Day note')).toHaveValue('Cold rock, good feet.');
  await expect(today).toContainText('left hand too short');
  await expect(today).toContainText('2 attempts');

  // A send closes the project.
  await page.getByRole('button', { name: 'Log attempts' }).click();
  await page.getByRole('button', { name: 'Sent!' }).click();
  await page.getByRole('button', { name: 'Open the diary' }).click();
  await expect(page.getByTestId('journal-status')).toContainText('Sent on');
});

test('log attempts on a past day, then move one to another day from the diary', async ({ page }) => {
  await openWithMoves(page, 'Lead');
  await startLogging(page);
  const status = page.getByTestId('diary-status');
  const pad = (n: number) => String(n).padStart(2, '0');
  const dayOf = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  await expect(status.getByTestId('day-field-value')).toHaveText('Today');
  await page.getByLabel('Date of the attempts').fill(dayOf(3));
  await expect(status.getByTestId('day-field-value')).not.toHaveText('Today');
  await page.getByRole('button', { name: 'Sent!' }).click();
  await expect(status).toContainText('1 attempt');

  // Back to today: that day has nothing yet.
  await page.getByLabel('Date of the attempts').fill(dayOf(0));
  await expect(status.getByTestId('day-field-value')).toHaveText('Today');
  await expect(status).toContainText('no attempts');

  // The diary has a page for that day; its attempt moves to today.
  await page.getByRole('button', { name: 'Open the diary' }).click();
  const past = page.getByTestId('journal-day');
  await expect(past).toHaveCount(1);
  await expect(past).toContainText('1 attempt');
  await past.getByRole('button', { name: /Attempt 1/ }).click();
  await past.getByLabel('Date').fill(dayOf(0));
  await expect(page.getByTestId('journal-day')).toHaveCount(0);
  await expect(page.getByTestId('journal-today')).toContainText('1 attempt');
});

test('several reasons for one fall, and an own reason that comes back next time', async ({ page }) => {
  const { tap } = await openWithMoves(page, 'Lead');
  await startLogging(page);
  const status = page.getByTestId('diary-status');
  const sheet = page.getByRole('dialog');
  const reason = (name: string) => sheet.getByRole('checkbox', { name, exact: true });

  await page.getByRole('button', { name: 'Fell' }).click();
  await tap(0.6, 0.5);
  await reason('Pumped').click();
  await reason('Head game').click();
  await reason('Other').click();
  await expect(sheet.getByLabel('Write your reason')).toBeFocused();
  await sheet.getByLabel('Write your reason').fill('cold hands');
  await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(reason('cold hands')).toBeChecked();
  await expect(reason('Other')).not.toBeChecked();
  await sheet.getByRole('button', { name: 'Save attempt' }).click();
  await expect(status).toContainText('fell on move 2 · Pumped + Head game + cold hands');

  // Next fall: it is one of the buttons. Another one, typed but not added, is saved all the same.
  await page.getByRole('button', { name: 'Fell' }).click();
  await tap(0.4, 0.3);
  await expect(reason('cold hands')).not.toBeChecked();
  await reason('cold hands').click();
  await reason('Other').click();
  await sheet.getByLabel('Write your reason').fill('wet rock');
  await sheet.getByRole('button', { name: 'Save attempt' }).click();
  await expect(status).toContainText('fell on move 3 · cold hands + wet rock');

  // In the diary the reasons can be changed; two quick taps both count.
  await page.getByRole('button', { name: 'Open the diary' }).click();
  const today = page.getByTestId('journal-today');
  await expect(page.getByRole('region', { name: 'Overview' })).toContainText('Reasons: cold hands 2');
  await today.getByRole('button', { name: /Attempt 2/ }).click();
  await today.getByRole('checkbox', { name: 'cold hands' }).click();
  await today.getByRole('checkbox', { name: 'Foot slipped' }).click();
  await expect(today.getByRole('button', { name: /Attempt 2/ })).toContainText('fell on move 3 · Foot slipped + wet rock');

  // On another project they are offered too.
  await openWithMoves(page, 'Boulder', true);
  await startLogging(page);
  await page.getByRole('button', { name: 'Fell' }).click();
  await page.getByRole('button', { name: 'No hold' }).click();
  await expect(reason('wet rock')).toBeVisible();
});

test('tap a day to change its date, tap an attempt to fix its details', async ({ page }) => {
  const { tap } = await openWithMoves(page, 'Lead');
  await startLogging(page);
  await page.getByRole('button', { name: 'Fell' }).click();
  await tap(0.6, 0.5);
  await page.getByRole('dialog').getByRole('checkbox', { name: 'Pumped' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save attempt' }).click();
  await page.getByRole('button', { name: 'Open the diary' }).click();
  const today = page.getByTestId('journal-today');
  const past = page.getByTestId('journal-day');

  // The attempt: another move, then a send and back, which keeps the details of the fall.
  const row = today.getByRole('button', { name: /Attempt 1/ });
  await row.click();
  await today.getByRole('button', { name: 'Increase' }).click();
  await expect(row).toContainText('fell on move 3 · Pumped');
  await today.getByRole('radio', { name: 'Sent!' }).click();
  await expect(row).toContainText('sent!');
  await expect(today.getByRole('checkbox', { name: 'Pumped' })).toHaveCount(0);
  await today.getByRole('radio', { name: 'Fell' }).click();
  await expect(row).toContainText('fell on move 3 · Pumped');

  // The day: note and attempt go together, and only when the button is tapped.
  await today.getByLabel('Day note').fill('Cold rock.');
  const d = new Date();
  d.setDate(d.getDate() - 3);
  const pad = (n: number) => String(n).padStart(2, '0');
  const earlier = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  await today.getByRole('button', { name: 'Change date' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: 'Move the day' })).toBeDisabled();
  await sheet.getByLabel('Date').fill(earlier);
  await expect(past).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Move the day' }).click();
  await expect(past).toContainText('Cold rock.');
  await expect(past).toContainText('fell on move 3 · Pumped');
  await expect(today.getByLabel('Day note')).toHaveValue('');
  await expect(today.getByRole('button', { name: 'Change date' })).toHaveCount(0);

  // Back onto a day that has its own page: the sheet says so, and both notes stay.
  await today.getByLabel('Day note').fill('Warmer today.');
  await today.getByLabel('Day note').blur();
  await expect(today.getByRole('button', { name: 'Change date' })).toBeVisible();
  await past.getByRole('button', { name: 'Change date' }).click();
  const now = new Date();
  await sheet.getByLabel('Date').fill(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
  await expect(sheet.getByRole('status')).toContainText('already has a page');
  await sheet.getByRole('button', { name: 'Move the day' }).click();
  await expect(past).toHaveCount(0);
  await expect(today.getByLabel('Day note')).toHaveValue('Warmer today.\n\nCold rock.');
  await expect(today).toContainText('fell on move 3 · Pumped');
});
