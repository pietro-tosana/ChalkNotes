// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An app installed on the Home Screen is rarely reloaded: iOS keeps it in the background and
 * brings it back as it was, so the browser's own check for a new service worker (on navigation)
 * almost never runs and a new release would stay unseen for days. The app asks for one itself
 * when it comes back to the foreground, and every hour while it stays open; the PWA prompt then
 * offers the update as usual (never applied by itself).
 */

/** Least time between two checks: switching apps back and forth must not hit the server each time. */
export const MIN_CHECK_GAP_MS = 60_000;
/** While the app stays in the foreground. */
export const CHECK_EVERY_MS = 60 * 60_000;

export function shouldCheck(now: number, lastCheck: number, online: boolean): boolean {
  return online && now - lastCheck >= MIN_CHECK_GAP_MS;
}

/** Starts the checks for a registered service worker; returns what stops them. */
export function watchForUpdates(registration: ServiceWorkerRegistration): () => void {
  let last = Date.now();
  const check = () => {
    const now = Date.now();
    if (!shouldCheck(now, last, navigator.onLine)) return;
    last = now;
    // A failed check (offline, server down) is retried at the next chance.
    registration.update().catch(() => undefined);
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') check();
  };
  document.addEventListener('visibilitychange', onVisible);
  const id = window.setInterval(check, CHECK_EVERY_MS);
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.clearInterval(id);
  };
}
