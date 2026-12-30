// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openTools } from './helpers';

async function openNewProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByLabel('Route / boulder name').fill('Nodi');
  await page.getByRole('dialog').getByRole('button', { name: 'Create and open' }).click();
  const canvas = page.getByTestId('canvas');
  await expect(canvas.locator('canvas').first()).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const at = (fx: number, fy: number) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });
  const tap = async (fx: number, fy: number) => {
    const p = at(fx, fy);
    await page.mouse.click(p.x, p.y);
  };
  return { canvas, at, tap };
}

const inspector = (page: Page) => page.getByTestId('inspector');
/** Screen point on the route line at the height `fy` of the canvas. */
async function onLine(page: Page, fy: number) {
  const b = (await page.getByTestId('route-line').boundingBox())!;
  return { x: b.x + 20, y: b.y + b.height * fy };
}
const pressed = (l: Locator) => expect(l).toHaveAttribute('aria-pressed', 'true');

test('place, edit, drag and delete nodes with auto numbering', async ({ page }) => {
  const { canvas, at, tap } = await openNewProject(page);

  // Nothing armed: a tap places nothing.
  await tap(0.5, 0.5);
  await expect(canvas).toHaveAttribute('data-nodes', '0');

  await page.getByRole('button', { name: 'Left hand' }).click();
  await pressed(page.getByRole('button', { name: 'Left hand' }));
  await tap(0.3, 0.7);
  await expect(canvas).toHaveAttribute('data-nodes', '1');
  await expect(inspector(page)).toContainText('Left hand · move 1');

  await page.getByRole('button', { name: 'Right hand' }).click();
  await tap(0.6, 0.5);
  await expect(inspector(page)).toContainText('Right hand · move 2');

  // Every node opens the next move; hand and foot together are set in the item sheet.
  await expect(page.getByRole('button', { name: 'Same move' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Deselect' }).click();
  await page.getByRole('button', { name: 'Left foot' }).click();
  await tap(0.35, 0.8);
  await expect(inspector(page)).toContainText('Left foot · move 3');
  await page.getByRole('button', { name: 'Edit' }).click();
  const together = page.getByRole('dialog').getByRole('switch', { name: /Same move/ });
  await expect(page.getByRole('dialog')).toContainText('Together with: Right hand (move 2).');
  await together.check();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(inspector(page)).toContainText('Left foot · move 2');
  // A foot is not a matched hold: it has the foot swap, the other foot taking it over a move later.
  await page.getByRole('button', { name: 'Edit' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('switch', { name: /Matched hold/ })).toHaveCount(0);
  await sheet.getByRole('switch', { name: /Foot swap/ }).check();
  await expect(sheet.getByText('Other foot’s move')).toBeVisible();
  // "Done" is the wide button of the sheet, delete the small one beside it.
  const done = (await sheet.getByRole('button', { name: 'Done' }).boundingBox())!;
  const del = (await sheet.getByRole('button', { name: 'Delete' }).boundingBox())!;
  expect(done.width).toBeGreaterThan(del.width);
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(inspector(page)).toContainText('Left foot · moves 2+3');
  await page.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByRole('switch', { name: /Foot swap/ }).uncheck();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(inspector(page)).toContainText('Left foot · move 2');
  await page.getByRole('button', { name: 'Deselect' }).click();

  // Edit the right hand: hold type and note.
  await page.getByRole('button', { name: 'Left foot' }).click(); // disarm
  await tap(0.6, 0.5);
  await expect(inspector(page)).toContainText('Right hand');
  await page.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByRole('radio', { name: 'Crimp', exact: true }).click();
  await sheet.getByLabel('Note').fill('thumb catch');
  // Matched: the left hand joins at the next move, and that can be moved later.
  await sheet.getByRole('switch', { name: /Matched hold/ }).check();
  await expect(sheet.getByRole('group', { name: 'Other hand’s move' })).toContainText('3');
  // It is the last move: automatic numbering leaves no gap to step into.
  await expect(sheet.getByRole('group', { name: 'Other hand’s move' }).getByRole('button', { name: 'Increase' })).toBeDisabled();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(inspector(page)).toContainText('Right hand · moves 2+3 · Crimp');
  await page.getByRole('button', { name: 'Edit' }).click();
  await sheet.getByRole('switch', { name: /Matched hold/ }).uncheck();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(inspector(page)).toContainText('Right hand · move 2 · Crimp');

  // Drag the selected node: it moves by the finger offset.
  const from = at(0.6, 0.5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y - 80, { steps: 6 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Deselect' }).click();
  await page.mouse.click(from.x, from.y);
  await expect(inspector(page)).toHaveCount(0);
  await page.mouse.click(from.x + 60, from.y - 80);
  await expect(inspector(page)).toContainText('Right hand');

  // One undo puts the whole drag back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Deselect' }).click();
  await page.mouse.click(from.x, from.y);
  await expect(inspector(page)).toContainText('Right hand');

  // Delete the first hand: moves stay consecutive.
  await page.getByRole('button', { name: 'Deselect' }).click();
  await tap(0.3, 0.7);
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  await tap(0.6, 0.5);
  await expect(inspector(page)).toContainText('Right hand · move 1 · Crimp');

  // Persisted.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('canvas')).toHaveAttribute('data-nodes', '2');
});

test('a hold or a marker added afterwards takes the move of its height', async ({ page }) => {
  const { canvas, tap } = await openNewProject(page);
  // The route drawn in order, hand over hand.
  await page.getByRole('button', { name: 'Left hand' }).click();
  await tap(0.3, 0.85);
  await page.getByRole('button', { name: 'Right hand' }).click();
  await tap(0.6, 0.6);
  await page.getByRole('button', { name: 'Left hand' }).click();
  await tap(0.3, 0.35);
  await expect(inspector(page)).toContainText('Left hand · move 3');
  // A left hand forgotten just above the first one: it becomes move 2, the others move on.
  await tap(0.3, 0.78);
  await expect(canvas).toHaveAttribute('data-nodes', '4');
  await expect(inspector(page)).toContainText('Left hand · move 2');
  await page.getByRole('button', { name: 'Left hand' }).click(); // disarm
  await page.getByRole('button', { name: 'Deselect' }).click();
  await tap(0.3, 0.35);
  await expect(inspector(page)).toContainText('Left hand · move 4');
  await page.getByRole('button', { name: 'Deselect' }).click();
  // A rest added afterwards low on the wall, under the right hand: after move 2, not at the end.
  await page.getByTestId('marker-strip').getByRole('button', { name: 'Rest' }).click();
  await tap(0.5, 0.72);
  await expect(inspector(page)).toContainText('Rest · after 2');
  // A chain at the top: after the last move.
  await page.getByRole('button', { name: 'Deselect' }).click();
  await page.getByTestId('marker-strip').getByRole('button', { name: 'Chain' }).click();
  await tap(0.5, 0.1);
  await expect(inspector(page)).toContainText('after 4');
});

test('the numbers follow when a hold is added, renumbered or dragged in the first part', async ({ page }) => {
  const { canvas, at, tap } = await openNewProject(page);
  // All the hands first: 1 to 6, climbing.
  const ys = [0.8, 0.7, 0.6, 0.5, 0.4, 0.3];
  for (const [i, y] of ys.entries()) {
    await page.getByRole('button', { name: i % 2 ? 'Right hand' : 'Left hand' }).click();
    await tap(i % 2 ? 0.65 : 0.35, y);
  }
  await expect(inspector(page)).toContainText('Right hand · move 6');
  const lookAt = async (fx: number, fy: number, text: string) => {
    await page.getByRole('button', { name: 'Deselect' }).click();
    await tap(fx, fy);
    await expect(inspector(page)).toContainText(text);
  };

  // A foot added afterwards at the start: once both hands are above it, and the rest makes room.
  await page.getByRole('button', { name: 'Left foot' }).click();
  await tap(0.45, 0.88);
  await expect(inspector(page)).toContainText('Left foot · move 3');
  await page.getByRole('button', { name: 'Left foot' }).click(); // disarm
  await lookAt(0.65, 0.3, 'Right hand · move 7');

  // One step back with the stepper: only the neighbour changes number, nothing else to fix by hand.
  await lookAt(0.45, 0.88, 'Left foot · move 3');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Decrease' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await expect(inspector(page)).toContainText('Left foot · move 2');
  await lookAt(0.65, 0.7, 'Right hand · move 3');
  await lookAt(0.65, 0.3, 'Right hand · move 7');

  // Dragged up the wall, the foot takes the move of its new height; one undo puts everything back.
  await lookAt(0.45, 0.88, 'Left foot · move 2');
  const from = at(0.45, 0.88);
  const to = at(0.45, 0.55);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await expect(inspector(page)).toContainText('Left foot · move 6');
  await lookAt(0.65, 0.7, 'Right hand · move 2');
  await page.getByRole('button', { name: 'Undo' }).click();
  await lookAt(0.45, 0.88, 'Left foot · move 2');

  // Deleted: the others close up.
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(canvas).toHaveAttribute('data-nodes', '6');
  await tap(0.65, 0.3);
  await expect(inspector(page)).toContainText('Right hand · move 6');
});

test('an unselected hold pans the wall; tap it first to drag it, then undo', async ({ page }) => {
  const { canvas, at, tap } = await openNewProject(page);
  await page.getByRole('button', { name: 'Left hand' }).click();
  await tap(0.3, 0.6);
  await page.getByRole('button', { name: 'Right foot' }).click();
  await tap(0.6, 0.8);
  await page.getByRole('button', { name: 'Right foot' }).click(); // disarm
  await page.getByRole('button', { name: 'Deselect' }).click();
  await expect(canvas).toHaveAttribute('data-nodes', '2');

  // A drag that starts on an unselected hold pans the wall: the hold stays where it is on the wall.
  const vx = Number(await canvas.getAttribute('data-vx'));
  const start = at(0.3, 0.6);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 40, start.y, { steps: 6 });
  await page.mouse.up();
  await expect(inspector(page)).toHaveCount(0);
  await expect.poll(async () => Number(await canvas.getAttribute('data-vx'))).toBeCloseTo(vx + 40, 0);

  // Tap the hold (it moved with the wall) to select it: now it follows the finger.
  const from = { x: start.x + 40, y: start.y };
  await page.mouse.click(from.x, from.y);
  await expect(inspector(page)).toContainText('Left hand');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 50, from.y - 70, { steps: 6 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Deselect' }).click();
  await page.mouse.click(from.x, from.y);
  await expect(inspector(page)).toHaveCount(0);
  await page.mouse.click(from.x + 50, from.y - 70);
  await expect(inspector(page)).toContainText('Left hand');

  // A marker of the route line works the same way once selected, up and down.
  await page.getByRole('button', { name: 'Deselect' }).click();
  await page.getByTestId('marker-strip').getByRole('button', { name: 'Rest' }).click();
  await tap(0.7, 0.3);
  await page.getByRole('button', { name: 'Deselect' }).click();
  await page.getByRole('button', { name: 'Rest' }).click(); // disarm
  const badge = await onLine(page, 0.3);
  await page.mouse.click(badge.x, badge.y);
  await expect(inspector(page)).toContainText('Rest');
  await page.mouse.move(badge.x, badge.y);
  await page.mouse.down();
  await page.mouse.move(badge.x, badge.y + 60, { steps: 6 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Deselect' }).click();
  await page.mouse.click(badge.x, badge.y + 60);
  await expect(inspector(page)).toContainText('Rest');
  await page.getByRole('button', { name: 'Deselect' }).click();

  // One undo per drag: back through the marker drag, the marker, then the hand drag.
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(canvas).toHaveAttribute('data-markers', '0');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(canvas).toHaveAttribute('data-nodes', '2');
  await page.mouse.click(from.x, from.y);
  await expect(inspector(page)).toContainText('Left hand');
});

test('markers and layers', async ({ page }) => {
  const { canvas, tap } = await openNewProject(page);
  // Every marker is in the strip, with its name; the strip scrolls sideways to the last one.
  const strip = page.getByTestId('marker-strip');
  for (const name of ['Clip', 'Rest', 'Breathe', 'Chain', 'Fall', 'Crux', 'Note']) await expect(strip.getByRole('button', { name })).toBeAttached();
  await strip.getByRole('button', { name: 'Note' }).scrollIntoViewIfNeeded();
  await expect(strip.getByRole('button', { name: 'Note' })).toBeInViewport();
  await strip.getByRole('button', { name: 'Clip' }).click();
  await pressed(page.getByRole('button', { name: 'Clip' }));
  await tap(0.5, 0.3);
  await expect(canvas).toHaveAttribute('data-markers', '1');
  await expect(inspector(page)).toContainText('Clip');
  await page.getByRole('button', { name: 'Deselect' }).click();
  await page.getByRole('button', { name: 'Clip' }).click(); // disarm
  await expect(strip).toBeVisible();

  // The chain at the top is a tactic, like a clip.
  await strip.getByRole('button', { name: 'Chain' }).click();
  await tap(0.5, 0.12);
  await expect(canvas).toHaveAttribute('data-markers', '2');
  await expect(inspector(page)).toContainText('Chain');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(canvas).toHaveAttribute('data-markers', '1');
  await strip.getByRole('button', { name: 'Chain' }).click(); // disarm

  // The crux marker (a key) lands on the crux layer.
  await strip.getByRole('button', { name: 'Crux' }).click();
  await tap(0.3, 0.6);
  await expect(canvas).toHaveAttribute('data-markers', '2');
  await expect(inspector(page)).toContainText('Crux');
  await page.getByRole('button', { name: 'Deselect' }).click();
  await strip.getByRole('button', { name: 'Crux' }).click(); // disarm

  // Hide the tactics layer: the marker can no longer be selected, and clips are disabled.
  await openTools(page);
  await page.getByRole('button', { name: 'Layers' }).click();
  const tactics = page.getByRole('dialog').getByRole('region', { name: 'Tactics' });
  await tactics.getByRole('switch', { name: 'Visible' }).click();
  await expect(tactics.getByRole('switch', { name: 'Visible' })).toHaveAttribute('aria-checked', 'false');
  // Lock movements: limb buttons are disabled.
  await page.getByRole('dialog').getByRole('region', { name: 'Moves' }).getByRole('switch', { name: 'Locked' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Left hand' })).toBeDisabled();
  await tap(0.5, 0.3 - 0.03);
  await expect(inspector(page)).toHaveCount(0);
  await expect(strip.getByRole('button', { name: 'Clip' })).toBeDisabled();
  await expect(strip.getByRole('button', { name: 'Fall' })).toBeEnabled();
});

test('the highest of the falls is the high point', async ({ page }) => {
  const { canvas, tap } = await openNewProject(page);
  const strip = page.getByTestId('marker-strip');
  await strip.getByRole('button', { name: 'Fall' }).click();
  await tap(0.5, 0.75);
  // One fall alone is just a fall.
  await expect(inspector(page)).toContainText('Fall');
  await page.getByRole('button', { name: 'Deselect' }).click();
  await tap(0.5, 0.35);
  await expect(canvas).toHaveAttribute('data-markers', '2');
  await expect(inspector(page)).toContainText('High point');
  await page.getByRole('button', { name: 'Deselect' }).click();
  await strip.getByRole('button', { name: 'Fall' }).click(); // disarm
  const lower = await onLine(page, 0.75);
  await page.mouse.click(lower.x, lower.y);
  await expect(inspector(page)).toContainText('Fall');
  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByRole('dialog')).toContainText('high point');
});

test('a marker can be placed on the route line, at its height', async ({ page }) => {
  const { canvas } = await openNewProject(page);
  const line = page.getByTestId('route-line');
  await page.getByTestId('marker-strip').getByRole('button', { name: 'Rest' }).click();
  const spot = await onLine(page, 0.4);
  await page.mouse.click(spot.x, spot.y);
  await expect(canvas).toHaveAttribute('data-markers', '1');
  await expect(line).toHaveAttribute('data-items', '1');
  await expect(inspector(page)).toContainText('Rest');
  // The eye hides the line with the rest of the drawing, and the wall stays where it is on screen.
  await page.getByRole('button', { name: 'Deselect' }).click();
  const wallX = async () => (await canvas.boundingBox())!.x + Number(await canvas.getAttribute('data-vx'));
  const x = await wallX();
  await page.getByRole('button', { name: 'Hide the drawing' }).click();
  await expect(line).toHaveCount(0);
  await expect.poll(wallX).toBeCloseTo(x, 0);
  await page.getByRole('button', { name: 'Show the drawing' }).click();
  await expect(line).toBeVisible();
  await expect.poll(wallX).toBeCloseTo(x, 0);
});

test('sliding along the route line shows one section of the sequence at a time', async ({ page }) => {
  const { canvas, tap } = await openNewProject(page);
  for (const [i, y] of [0.85, 0.72, 0.59, 0.46, 0.33].entries()) {
    await page.getByRole('button', { name: i % 2 ? 'Right hand' : 'Left hand' }).click();
    await tap(i % 2 ? 0.6 : 0.35, y);
  }
  await expect(canvas).toHaveAttribute('data-nodes', '5');
  const vx = await canvas.getAttribute('data-vx');

  const from = await onLine(page, 0.88);
  const to = await onLine(page, 0.3);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y - 12, { steps: 2 });
  await expect(canvas).toHaveAttribute('data-section', '1-3');
  const row = page.getByTestId('section');
  await expect(row).toContainText('Moves 1–3 / 5');
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await expect(canvas).toHaveAttribute('data-section', '3-5');
  await page.mouse.up();
  // It stays after the finger is gone, and the wall was not panned.
  await expect(row).toContainText('Moves 3–5 / 5');
  await expect(canvas).toHaveAttribute('data-vx', vx!);

  await expect(row.getByRole('button', { name: 'Section above' })).toBeDisabled();
  await row.getByRole('button', { name: 'Section below' }).click();
  await expect(canvas).toHaveAttribute('data-section', '2-4');
  // A tap on an empty spot goes back to the whole route, without placing anything.
  await tap(0.15, 0.2);
  await expect(row).toHaveCount(0);
  await expect(canvas).toHaveAttribute('data-nodes', '5');
});

test('holding + or − keeps stepping, faster and faster, as one undo step', async ({ page }) => {
  const { canvas, tap } = await openNewProject(page);
  const strip = page.getByTestId('marker-strip');
  await strip.getByRole('button', { name: 'Crux' }).click();
  await tap(0.4, 0.5);
  await expect(canvas).toHaveAttribute('data-markers', '1');
  await page.getByRole('button', { name: 'Edit' }).click();
  const sheet = page.getByRole('dialog');
  const value = sheet.getByRole('group').locator('output');
  await expect(value).toHaveText('—');

  // A tap is one step.
  await sheet.getByRole('button', { name: 'Increase' }).click();
  await expect(value).toHaveText('1');

  // Held for a second and a half, it runs well past what tapping would give.
  const plus = (await sheet.getByRole('button', { name: 'Increase' }).boundingBox())!;
  await page.mouse.move(plus.x + plus.width / 2, plus.y + plus.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  const held = Number(await value.textContent());
  expect(held).toBeGreaterThan(10);
  // It stopped on release.
  await page.waitForTimeout(300);
  await expect(value).toHaveText(String(held));

  // Holding − stops at the bottom of the range.
  const minus = (await sheet.getByRole('button', { name: 'Decrease' }).boundingBox())!;
  await page.mouse.move(minus.x + minus.width / 2, minus.y + minus.height / 2);
  await page.mouse.down();
  await expect(value).toHaveText('—', { timeout: 5000 });
  await page.mouse.up();
  await sheet.getByRole('button', { name: 'Close' }).click();

  // The held − was one undo step: undo brings back the value before it.
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(value).toHaveText(String(held));
});
