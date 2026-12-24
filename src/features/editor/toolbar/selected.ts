// SPDX-License-Identifier: AGPL-3.0-only
import { activeBeta, highPointFallId } from '../../../model/edit';
import { t } from '../../../i18n';
import type { BetaNode, Marker, Project } from '../../../model/types';
import type { Selection } from '../../../store/uiStore';

export type SelectedItem = { type: 'node'; node: BetaNode } | { type: 'marker'; marker: Marker };

/** Resolves the selection against the document (it may be gone after an undo). */
export function selectedItem(project: Project, sel: Selection | null): SelectedItem | null {
  if (!sel) return null;
  const b = activeBeta(project);
  if (sel.type === 'node') {
    const node = b.nodes.find((n) => n.id === sel.id);
    return node ? { type: 'node', node } : null;
  }
  const marker = b.markers.find((m) => m.id === sel.id);
  return marker ? { type: 'marker', marker } : null;
}

/** A marker's name; the highest fall of the route is its high point. */
export const markerName = (project: Project, marker: Marker) =>
  marker.id === highPointFallId(activeBeta(project)) ? t.log.highPoint : t.marker[marker.kind];
