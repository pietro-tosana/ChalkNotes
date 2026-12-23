// SPDX-License-Identifier: AGPL-3.0-only
import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { t } from '../../i18n';
import { canDrawMap } from './geo';
import type { MapViewProps } from './MapView';

/** MapLibre is big (~450 KB compressed): it is loaded only when a map is opened (and precached). */
const MapView = lazy(() => import('./MapView'));

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn('Map unavailable', err);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The real map, or `fallback` (the sketch map) when it cannot be drawn: no WebGL, the map code
 * not loaded, or the base map never answering (offline before any visit). Once failed, the
 * fallback stays for this visit.
 */
export function LazyMap({ fallback, className = '', ...props }: MapViewProps & { fallback: ReactNode }) {
  const [failed, setFailed] = useState(() => !canDrawMap());
  if (failed) return <>{fallback}</>;
  const fail = (why: string) => {
    console.warn('Map unavailable:', why);
    setFailed(true);
    props.onFail?.(why);
  };
  return (
    <Boundary onError={() => fail('load')}>
      <Suspense
        fallback={
          <div className={`flex items-center justify-center bg-paper text-sm font-semibold text-muted ${className}`} role="status">
            {t.map.loading}
          </div>
        }
      >
        <MapView {...props} className={className} onFail={fail} />
      </Suspense>
    </Boundary>
  );
}
