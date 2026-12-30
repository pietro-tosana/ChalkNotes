// SPDX-License-Identifier: AGPL-3.0-only
import { create } from 'zustand';
import { NO_FILTER, type ProjectFilter } from '../model/overview';
import type { CatalogPlace } from '../catalog/types';
import type { Project } from '../model/types';

/** The one sheet open over the tabs (never nested: opening one replaces the other). */
export type LibrarySheet =
  | { mode: 'closed' }
  | { mode: 'add' }
  /** Paste the link of a shared beta (the Home Screen app of an iPhone cannot be opened by a link). */
  | { mode: 'link' }
  /** `place`: started from a crag of the map, already linked in Where. `pin`: from public betas of an unmapped crag. */
  | { mode: 'create'; place?: CatalogPlace; pin?: { name: string; lat: number; lon: number } }
  | { mode: 'menu'; project: Project }
  /** `thenPublish`: opened from Publish to add the place, which it goes back to. */
  | { mode: 'edit'; project: Project; thenPublish?: boolean }
  | { mode: 'publish'; project: Project }
  | { mode: 'cover'; project: Project }
  | { mode: 'export'; project: Project; kind: 'link' | 'png' | 'json' }
  | { mode: 'delete'; project: Project };

export type Notice = { kind: 'ok' | 'error'; text: string } | null;

export type ExploreView = 'community' | 'mine';

interface LibraryUi {
  sheet: LibrarySheet;
  notice: Notice;
  filter: ProjectFilter;
  /** Explore: other climbers' public betas or the climber's own places. */
  exploreView: ExploreView;
  setExploreView: (view: ExploreView) => void;
  openSheet: (sheet: LibrarySheet) => void;
  closeSheet: () => void;
  setNotice: (notice: Notice) => void;
  setFilter: (filter: ProjectFilter) => void;
}

/** Transient state of the tab screens, shared so any tab can open the project actions. */
export const useLibraryUi = create<LibraryUi>()((set) => ({
  sheet: { mode: 'closed' },
  notice: null,
  filter: NO_FILTER,
  exploreView: 'community',
  setExploreView: (exploreView) => set({ exploreView }),
  openSheet: (sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: { mode: 'closed' } }),
  setNotice: (notice) => set({ notice }),
  setFilter: (filter) => set({ filter }),
}));
