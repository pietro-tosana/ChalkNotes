// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect } from 'react';

/**
 * Keeps the screen on while `active` (Screen Wake Lock, Safari 16.4+), so the
 * phone does not lock mid-rehearsal. Silently does nothing where unsupported.
 * The lock is released by the system when the page is hidden, so it is asked
 * again when the page comes back.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let released = false;
    const request = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (released) void l.release();
          else lock = l;
        },
        () => {},
      );
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      released = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
