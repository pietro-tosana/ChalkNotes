// SPDX-License-Identifier: AGPL-3.0-only

/** The app runs from the Home Screen, not in a browser tab. */
export function isInstalled(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** A browser tab on an iPhone or iPad (iPadOS calls itself a Mac, but with a touch screen). */
export function isIosBrowser(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios && !isInstalled();
}
