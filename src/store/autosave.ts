// SPDX-License-Identifier: AGPL-3.0-only
import type { Project } from '../model/types';
import { useDocument } from './documentStore';

export interface Autosave {
  /** Writes the pending change now (if any) and waits for it. */
  flush: () => Promise<void>;
  stop: () => void;
}

/**
 * Debounced save of the open document. Loading a project does not trigger a save;
 * every later change of the same project does. Saves never overlap.
 */
export function startAutosave(
  save: (p: Project) => Promise<unknown>,
  { delay = 400, onError = (err: unknown) => console.error('Autosave failed', err) } = {},
): Autosave {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Project | null = null;
  let running: Promise<void> = Promise.resolve();

  const write = () => {
    clearTimeout(timer);
    timer = undefined;
    const doc = pending;
    pending = null;
    if (!doc) return running;
    running = running.then(() => save(doc)).then(
      () => undefined,
      (err: unknown) => onError(err),
    );
    return running;
  };

  const unsubscribe = useDocument.subscribe((state, prev) => {
    const p = state.project;
    if (!p || !prev.project || p === prev.project || p.id !== prev.project.id) return;
    pending = p;
    clearTimeout(timer);
    timer = setTimeout(write, delay);
  });

  return {
    flush: () => write(),
    stop: () => {
      unsubscribe();
      clearTimeout(timer);
    },
  };
}
