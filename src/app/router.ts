import { useSyncExternalStore } from 'react';

/**
 * Minimal hash router: works from any static host and inside the installed PWA
 * without server rewrites.
 *   #/           → library
 *   #/p/<id>     → editor
 */
export type Route = { name: 'library' } | { name: 'editor'; projectId: string };

export function parseHash(hash: string): Route {
  const m = /^#\/p\/([^/?#]+)/.exec(hash);
  if (m?.[1]) return { name: 'editor', projectId: decodeURIComponent(m[1]) };
  return { name: 'library' };
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseHash(hash);
}

export const navigate = {
  library: () => {
    window.location.hash = '#/';
  },
  editor: (projectId: string) => {
    window.location.hash = `#/p/${encodeURIComponent(projectId)}`;
  },
};
