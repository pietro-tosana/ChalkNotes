// SPDX-License-Identifier: AGPL-3.0-only
import type { ReactNode, RefObject } from 'react';
import { t } from '../../i18n';
import { IconButton } from '../../ui/Button';
import { MinusIcon, PlusIcon } from '../../ui/icons';
import type { MapController } from './MapView';

/** A solid round button floating on the map (solid background: readable over any terrain). */
export function MapButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <IconButton label={label} onClick={onClick} className="rounded-full border border-line bg-panel shadow-md active:bg-panel-2">
      {children}
    </IconButton>
  );
}

/**
 * Zoom in and out with one thumb (pinching needs two fingers, hard with a phone in one hand):
 * one solid pill, + above −, like every map app.
 */
export function ZoomButtons({ map }: { map: RefObject<MapController | null> }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-full border border-line bg-panel shadow-md" role="group" aria-label={t.map.zoom}>
      <IconButton label={t.map.zoomIn} onClick={() => map.current?.zoomBy(1)} className="rounded-none active:bg-panel-2">
        <PlusIcon />
      </IconButton>
      <span className="mx-2 h-px bg-line" aria-hidden />
      <IconButton label={t.map.zoomOut} onClick={() => map.current?.zoomBy(-1)} className="rounded-none active:bg-panel-2">
        <MinusIcon />
      </IconButton>
    </div>
  );
}
