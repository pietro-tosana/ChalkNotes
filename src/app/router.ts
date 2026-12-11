import { useSyncExternalStore } from 'react';

/**
 * Minimal hash router: works from any static host and inside the installed PWA
 * without server rewrites.
 *   #/            → Home tab
 *   #/progetti    → My projects tab
 *   #/esplora     → Explore tab
 *   #/profilo     → Profile tab
 *   #/p/<id>      → editor (#/p/<id>?registra opens it in attempt-log mode)
 *   #/p/<id>/diario → the project's diary
 */
export type TabName = 'home' | 'projects' | 'explore' | 'profile';
export type Route =
  | { name: 'tab'; tab: TabName }
  | { name: 'editor'; projectId: string; log: boolean }
  | { name: 'journal'; projectId: string };

export const TABS: readonly TabName[] = ['home', 'projects', 'explore', 'profile'];

const TAB_PATHS: Record<TabName, string> = {
  home: '#/',
  projects: '#/progetti',
  explore: '#/esplora',
  profile: '#/profilo',
};

export function parseHash(hash: string): Route {
  const m = /^#\/p\/([^/?#]+)(\/diario)?(\?registra)?/.exec(hash);
  if (m?.[1]) {
    const projectId = decodeURIComponent(m[1]);
    return m[2] ? { name: 'journal', projectId } : { name: 'editor', projectId, log: !!m[3] };
  }
  const path = hash.replace(/[?].*$/, '').replace(/\/$/, '');
  const tab = TABS.find((t) => TAB_PATHS[t].replace(/\/$/, '') === path);
  return { name: 'tab', tab: tab ?? 'home' };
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
    window.location.hash = `#/p/${encodeURIComponent(projectId)}${opts?.log ? '?registra' : ''}`;
  },
  journal: (projectId: string) => {
    window.location.hash = `#/p/${encodeURIComponent(projectId)}/diario`;
  },
};
