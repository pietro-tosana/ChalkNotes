// SPDX-License-Identifier: AGPL-3.0-only
import Dexie, { type EntityTable } from 'dexie';
import type { ID, ISODate } from '../model/types';

/**
 * IndexedDB layout. Projects are stored as raw JSON documents and always read back
 * through parseProject() (migrate + validate), so this table is typed as unknown data
 * plus the indexed fields.
 *
 * Dexie versions (this file) and SCHEMA_VERSION (the document) are independent:
 * a new index needs a Dexie version, a new document field needs a schema migration.
 */
export interface ProjectRow {
  id: ID;
  updatedAt: ISODate;
  doc: unknown;
}

export interface ImageRow {
  id: ID;
  blob: Blob;
  mime: string;
  width: number;
  height: number;
  createdAt: ISODate;
}

/** A voice note's sound (v11 documents point at it by `audioId`). */
export interface AudioRow {
  id: ID;
  blob: Blob;
  mime: string;
  durationMs: number;
  createdAt: ISODate;
}

export interface ThumbRow {
  projectId: ID;
  blob: Blob;
  /** updatedAt of the project version it was drawn from: a different value means stale. */
  updatedAt?: ISODate;
  /** Theme, arrows and colours it was drawn with (`drawingLook`): a different value means stale. */
  look?: string;
}

/** Transient-but-nice-to-keep editor state (e.g. last viewport), never exported. */
export interface UiStateRow {
  key: string;
  value: unknown;
}

export class ChalkNotesDB extends Dexie {
  projects!: EntityTable<ProjectRow, 'id'>;
  images!: EntityTable<ImageRow, 'id'>;
  thumbs!: EntityTable<ThumbRow, 'projectId'>;
  uiState!: EntityTable<UiStateRow, 'key'>;
  audio!: EntityTable<AudioRow, 'id'>;

  constructor(name = 'chalknotes') {
    super(name);
    this.version(1).stores({
      projects: 'id, updatedAt',
      images: 'id',
      thumbs: 'projectId',
      uiState: 'key',
    });
    // Voice notes of the diary.
    this.version(2).stores({ audio: 'id' });
  }
}

/**
 * The beta (site root) and the dev preview (/dev/) share one origin, so they would share one
 * database: the preview keeps its own, and a newer schema there never locks the beta out.
 */
export const db = new ChalkNotesDB(__DB_NAME__);
