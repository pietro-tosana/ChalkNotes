// SPDX-License-Identifier: MPL-2.0
import type { ReactNode } from 'react';
import { IconButton } from '../../ui/Button';

/** A solid round button floating on the map (solid background: readable over any terrain). */
export function MapButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <IconButton label={label} onClick={onClick} className="rounded-full border border-line bg-panel shadow-md active:bg-panel-2">
      {children}
    </IconButton>
  );
}
