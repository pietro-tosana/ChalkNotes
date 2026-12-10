import type { Viewport } from '../model/geometry';
import type { ID } from '../model/types';
import { db as defaultDb, type ChalkNotesDB } from './database';

const viewportKey = (projectId: ID) => `viewport:${projectId}`;

function isViewport(v: unknown): v is Viewport {
  const o = v as Partial<Viewport> | null;
  return !!o && [o.x, o.y, o.scale].every((n) => typeof n === 'number' && Number.isFinite(n)) && o.scale! > 0;
}

/** Editor state worth keeping between visits, never part of the document or the export. */
export function uiStateRepo(db: ChalkNotesDB = defaultDb) {
  return {
    async getViewport(projectId: ID): Promise<Viewport | undefined> {
      const value = (await db.uiState.get(viewportKey(projectId)))?.value;
      return isViewport(value) ? value : undefined;
    },
    async setViewport(projectId: ID, viewport: Viewport): Promise<void> {
      await db.uiState.put({ key: viewportKey(projectId), value: viewport });
    },
  };
}

export const uiState = uiStateRepo();
