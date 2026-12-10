import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { t } from '../i18n/it';
import { Button } from '../ui/Button';

/**
 * Updates are never applied by themselves: reloading mid-edit at the crag would be
 * terrible. The user decides when.
 */
export function PwaPrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  // "Offline ready" is informational: it goes away by itself.
  useEffect(() => {
    if (!offlineReady || needRefresh) return;
    const id = window.setTimeout(() => setOfflineReady(false), 4000);
    return () => window.clearTimeout(id);
  }, [offlineReady, needRefresh, setOfflineReady]);

  if (!offlineReady && !needRefresh) return null;
  const close = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
  };
  return (
    // Sits just above the bottom bar: never covers the header or the thumb-zone controls.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3"
      style={{ bottom: 'calc(max(env(safe-area-inset-bottom), 0.75rem) + 5rem)' }}
    >
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-2xl border border-line bg-panel-2 py-1.5 pr-1.5 pl-4 shadow-xl">
        <p className="flex-1 text-sm font-semibold">{needRefresh ? t.pwa.updateAvailable : t.pwa.offlineReady}</p>
        {needRefresh && (
          <Button variant="primary" onClick={() => void updateServiceWorker(true)}>
            {t.pwa.update}
          </Button>
        )}
        <Button variant="ghost" onClick={close}>
          {t.pwa.dismiss}
        </Button>
      </div>
    </div>
  );
}
