// SPDX-License-Identifier: AGPL-3.0-only
import { newId, nowIso } from '../model/id';
import type { ID } from '../model/types';
import { db as defaultDb, type ChalkNotesDB } from './database';

/** Voice notes' sounds live here as Blobs, never inside the project document. */
export function audioRepo(db: ChalkNotesDB = defaultDb) {
  return {
    async add(blob: Blob, durationMs: number): Promise<ID> {
      const id = newId();
      await db.audio.add({ id, blob, mime: blob.type || 'audio/mp4', durationMs, createdAt: nowIso() });
      return id;
    },

    async getBlob(id: ID): Promise<Blob | undefined> {
      return (await db.audio.get(id))?.blob;
    },

    async remove(id: ID): Promise<void> {
      await db.audio.delete(id);
    },
  };
}

export const audio = audioRepo();
