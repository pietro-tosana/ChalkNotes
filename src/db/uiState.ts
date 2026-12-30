// SPDX-License-Identifier: AGPL-3.0-only
import type { Viewport } from '../model/geometry';
import type { ID } from '../model/types';
import { db as defaultDb, type ChalkNotesDB } from './database';

const PROFILE_NAME_KEY = 'profile:name';
const PROFILE_PHOTO_KEY = 'profile:photo';
const BAR_HIDDEN_KEY = 'editor:barHidden';
const sharedKey = (payload: string) => `shared:${payload}`;
const viewportKey = (projectId: ID) => `viewport:${projectId}`;

function isViewport(v: unknown): v is Viewport {
  const o = v as Partial<Viewport> | null;
  return !!o && [o.x, o.y, o.scale].every((n) => typeof n === 'number' && Number.isFinite(n)) && o.scale! > 0;
}

/** UI state worth keeping between visits, never part of the document or the export. */
export function uiStateRepo(db: ChalkNotesDB = defaultDb) {
  return {
    /** A view saved before the wall made room for the route line (no `line` mark) is off centre: ignored. */
    async getViewport(projectId: ID): Promise<Viewport | undefined> {
      const value = (await db.uiState.get(viewportKey(projectId)))?.value;
      if (!isViewport(value) || !(value as { line?: boolean }).line) return undefined;
      return { x: value.x, y: value.y, scale: value.scale };
    },
    async setViewport(projectId: ID, viewport: Viewport): Promise<void> {
      await db.uiState.put({ key: viewportKey(projectId), value: { ...viewport, line: true } });
    },
    /** Editor bottom bar folded away (a preference for every project). */
    async getBarHidden(): Promise<boolean> {
      return (await db.uiState.get(BAR_HIDDEN_KEY))?.value === true;
    },
    async setBarHidden(hidden: boolean): Promise<void> {
      await db.uiState.put({ key: BAR_HIDDEN_KEY, value: hidden });
    },
    /** The project a shared beta was saved as on this device, by the data of its link. */
    async getSavedBeta(payload: string): Promise<ID | undefined> {
      const value = (await db.uiState.get(sharedKey(payload)))?.value;
      return typeof value === 'string' ? value : undefined;
    },
    async setSavedBeta(payload: string, projectId: ID): Promise<void> {
      await db.uiState.put({ key: sharedKey(payload), value: projectId });
    },
    /** The climber's name, local to this device until accounts exist (M6). */
    async getProfileName(): Promise<string> {
      const value = (await db.uiState.get(PROFILE_NAME_KEY))?.value;
      return typeof value === 'string' ? value : '';
    },
    async setProfileName(name: string): Promise<void> {
      await db.uiState.put({ key: PROFILE_NAME_KEY, value: name.slice(0, 40) });
    },
    /**
     * The climber's photo (a small square JPEG), local to this device like the name. It lives
     * here and not in `images`, so the garbage collection of project media never touches it.
     */
    async getProfilePhoto(): Promise<Blob | undefined> {
      const value = (await db.uiState.get(PROFILE_PHOTO_KEY))?.value;
      return value instanceof Blob ? value : undefined;
    },
    async setProfilePhoto(photo: Blob | null): Promise<void> {
      if (photo) await db.uiState.put({ key: PROFILE_PHOTO_KEY, value: photo });
      else await db.uiState.delete(PROFILE_PHOTO_KEY);
    },
  };
}

export const uiState = uiStateRepo();
