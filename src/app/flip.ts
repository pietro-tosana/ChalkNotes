// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The wall and the diary are the two sides of one sheet: going from one to the other turns it over
 * (the browser's View Transitions; the look is in index.css under "Turning the sheet"). A browser
 * without them, or a phone set to reduce motion, changes screen at once.
 */
export type Side = 'wall' | 'diary';

/** The other side is given this long to load before the sheet turns anyway. */
const LOAD_MS = 1000;

let waiting: { side: Side; done: () => void } | null = null;

/** Called by each screen once it has something to show. */
export function sideShown(side: Side): void {
  if (waiting?.side === side) waiting.done();
}

function shown(side: Side): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      waiting = null;
      resolve();
    };
    const timer = setTimeout(done, LOAD_MS);
    waiting = { side, done };
  });
}

/** Turns the sheet to `side`; `go` is the navigation that shows that screen. */
export function flipTo(side: Side, go: () => void): void {
  const root = document.documentElement;
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // A second tap while the sheet is turning just navigates.
  if (still || root.dataset.flip || typeof document.startViewTransition !== 'function') return go();
  root.dataset.flip = side;
  const turn = document.startViewTransition(() => {
    const ready = shown(side);
    go();
    return ready;
  });
  turn.ready.catch(() => {}); // skipped (e.g. the app went to the background): the screen has changed anyway
  const end = () => {
    delete root.dataset.flip;
  };
  turn.finished.then(end, end);
}
