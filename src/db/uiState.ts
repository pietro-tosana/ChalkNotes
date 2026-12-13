import type { Viewport } from '../model/geometry';
import type { ID } from '../model/types';
import { db as defaultDb, type ChalkNotesDB } from './database';

const PROFILE_NAME_KEY = 'profile:name';
const BAR_HIDDEN_KEY = 'editor:barHidden';
const viewportKey = (projectId: ID) => `viewport:${projectId}`;

function isViewport(v: unknown): v is Viewport {
  const o = v as Partial<Viewport> | null;
  return !!o && [o.x, o.y, o.scale].every((n) => typeof n === 'number' && Number.isFinite(n)) && o.scale! > 0;
}

/** UI state worth keeping between visits, never part of the document or the export. */
export function uiStateRepo(db: ChalkNotesDB = defaultDb) {
  return {
    async getViewport(projectId: ID): Promise<Viewport | undefined> {
      const value = (await db.uiState.get(viewportKey(projectId)))?.value;
      return isViewport(value) ? value : undefined;
    },
    async setViewport(projectId: ID, viewport: Viewport): Promise<void> {
      await db.uiState.put({ key: viewportKey(projectId), value: viewport });
    },
    /** Editor bottom bar folded away (a preference for every project). */
    async getBarHidden(): Promise<boolean> {
      return (await db.uiState.get(BAR_HIDDEN_KEY))?.value === true;
    },
    async setBarHidden(hidden: boolean): Promise<void> {
      await db.uiState.put({ key: BAR_HIDDEN_KEY, value: hidden });
    },
    /** The climber's name, local to this device until accounts exist (M6). */
    async getProfileName(): Promise<string> {
      const value = (await db.uiState.get(PROFILE_NAME_KEY))?.value;
      return typeof value === 'string' ? value : '';
    },
    async setProfileName(name: string): Promise<void> {
      await db.uiState.put({ key: PROFILE_NAME_KEY, value: name.slice(0, 40) });
    },
  };
}

export const uiState = uiStateRepo();
