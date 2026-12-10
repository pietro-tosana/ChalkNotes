import { newId, nowIso } from '../model/id';
import type { ID } from '../model/types';
import { db as defaultDb, type ChalkNotesDB } from './database';

/** Photos live here as Blobs, never inside the project document. */
export function imagesRepo(db: ChalkNotesDB = defaultDb) {
  return {
    async add(blob: Blob, width: number, height: number): Promise<ID> {
      const id = newId();
      await db.images.add({ id, blob, mime: blob.type || 'image/jpeg', width, height, createdAt: nowIso() });
      return id;
    },

    async getBlob(id: ID): Promise<Blob | undefined> {
      return (await db.images.get(id))?.blob;
    },

    /**
     * Deletes images that no stored project references (e.g. a photo replaced in
     * the editor). Call it only after pending saves are flushed.
     */
    async collectGarbage(): Promise<number> {
      return db.transaction('rw', [db.projects, db.images], async () => {
        const used = new Set<string>();
        await db.projects.each((row) => {
          const imageId = (row.doc as { background?: { photo?: { imageId?: unknown } } } | undefined)?.background?.photo
            ?.imageId;
          if (typeof imageId === 'string') used.add(imageId);
        });
        const orphans = (await db.images.toCollection().primaryKeys()).filter((id) => !used.has(id));
        await db.images.bulkDelete(orphans);
        return orphans.length;
      });
    },
  };
}

export const images = imagesRepo();
