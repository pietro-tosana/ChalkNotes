// SPDX-License-Identifier: AGPL-3.0-only
import { newId, nowIso } from '../model/id';
import { mediaOfRaw } from '../model/media';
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
     * Deletes the photos and voice notes that no stored project references (a photo replaced in
     * the editor, a cover picked in a form that was then closed). Call it only after pending
     * saves are flushed. Returns how many Blobs went.
     */
    async collectGarbage(): Promise<number> {
      return db.transaction('rw', [db.projects, db.images, db.audio], async () => {
        const usedImages = new Set<string>();
        const usedAudio = new Set<string>();
        await db.projects.each((row) => {
          const refs = mediaOfRaw(row.doc);
          refs.images.forEach((id) => usedImages.add(id));
          refs.audio.forEach((id) => usedAudio.add(id));
        });
        const images = (await db.images.toCollection().primaryKeys()).filter((id) => !usedImages.has(id));
        const audio = (await db.audio.toCollection().primaryKeys()).filter((id) => !usedAudio.has(id));
        await db.images.bulkDelete(images);
        await db.audio.bulkDelete(audio);
        return images.length + audio.length;
      });
    },
  };
}

export const images = imagesRepo();
