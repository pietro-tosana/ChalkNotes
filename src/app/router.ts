// SPDX-License-Identifier: AGPL-3.0-only
import { useSyncExternalStore } from 'react';

/**
 * Minimal hash router: works from any static host and inside the installed PWA
 * without server rewrites.
 *   #/            → Home tab
 *   #/projects    → My projects tab
 *   #/explore     → Explore tab
 *   #/profile     → Profile tab
 *   #/p/<id>      → editor (#/p/<id>?log opens it in attempt-log mode)
 *   #/p/<id>/diary → the project's diary
 *   #/b/<data>    → a beta shared as a link, the whole of it in <data> (features/io/betaLink.ts)
 * The Italian paths of the first versions (#/progetti, ?registra, /diario…) still work.
 */
export type TabName = 'home' | 'projects' | 'explore' | 'profile';
export type Route =
  | { name: 'tab'; tab: TabName }
  | { name: 'editor'; projectId: string; log: boolean }
  | { name: 'journal'; projectId: string }
  | { name: 'shared'; payload: string };

export const TABS: readonly TabName[] = ['home', 'projects', 'explore', 'profile'];

const TAB_PATHS: Record<TabName, string> = {
  home: '#/',
  projects: '#/projects',
  explore: '#/explore',
  profile: '#/profile',
};

/** Paths used before the app went multilingual, kept so old links and bookmarks still open. */
const LEGACY_TAB_PATHS: Record<string, TabName> = {
  '#/progetti': 'projects',
  '#/esplora': 'explore',
  '#/profilo': 'profile',
};

export function parseHash(hash: string): Route {
  const m = /^#\/p\/([^/?#]+)(\/(?:diary|diario))?(\?(?:log|registra))?/.exec(hash);
  if (m?.[1]) {
    const projectId = decodeURIComponent(m[1]);
    return m[2] ? { name: 'journal', projectId } : { name: 'editor', projectId, log: !!m[3] };
  }
  const shared = /^#\/b\/([\w-]*)/.exec(hash);
  if (shared) return { name: 'shared', payload: shared[1] ?? '' };
  const path = hash.replace(/[?].*$/, '').replace(/\/$/, '');
  const tab = TABS.find((t) => TAB_PATHS[t].replace(/\/$/, '') === path);
  return { name: 'tab', tab: tab ?? LEGACY_TAB_PATHS[path] ?? 'home' };
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseHash(hash);
}

/** Tab to go back to from the editor (kept for the browser session only). */
const LAST_TAB_KEY = 'chalknotes:lastTab';

function lastTab(): TabName {
  try {
    const v = sessionStorage.getItem(LAST_TAB_KEY);
    return TABS.includes(v as TabName) ? (v as TabName) : 'home';
  } catch {
    return 'home';
  }
}

/** Called by the tab shell: the editor's back button returns to this tab. */
export function rememberTab(tab: TabName) {
  try {
    sessionStorage.setItem(LAST_TAB_KEY, tab);
  } catch {
    // Private mode: going back lands on Home, that is fine.
  }
}

export const navigate = {
  tab: (tab: TabName) => {
    rememberTab(tab);
    window.location.hash = TAB_PATHS[tab];
  },
  /** Back from the editor: the tab the project was opened from. */
  back: () => navigate.tab(lastTab()),
  editor: (projectId: string, opts?: { log?: boolean }) => {
    window.location.hash = `#/p/${encodeURIComponent(projectId)}${opts?.log ? '?log' : ''}`;
  },
  shared: (payload: string) => {
    window.location.hash = `#/b/${payload}`;
  },
  journal: (projectId: string) => {
    window.location.hash = `#/p/${encodeURIComponent(projectId)}/diary`;
  },
};
