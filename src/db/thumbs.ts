// SPDX-License-Identifier: AGPL-3.0-only
import type { ID, ISODate } from '../model/types';
import { db as defaultDb, type ChalkNotesDB, type ThumbRow } from './database';

/** Library previews: small images of the wall, redrawn when the project changes. */
export function thumbsRepo(db: ChalkNotesDB = defaultDb) {
  return {
    async all(): Promise<ThumbRow[]> {
      return db.thumbs.toArray();
    },

    /** Drops every preview, e.g. after a change of hand colours: the library redraws them. */
    async clear(): Promise<void> {
      await db.thumbs.clear();
    },

    /**
     * Stores a preview drawn from the project version `updatedAt`. Ignored if the
     * project was deleted or changed meanwhile, so no orphan or outdated row wins.
     */
    async put(projectId: ID, blob: Blob, updatedAt: ISODate): Promise<boolean> {
      return db.transaction('rw', [db.projects, db.thumbs], async () => {
        const row = await db.projects.get(projectId);
        if (!row || row.updatedAt !== updatedAt) return false;
        await db.thumbs.put({ projectId, blob, updatedAt });
        return true;
      });
    },
  };
}

export const thumbs = thumbsRepo();
