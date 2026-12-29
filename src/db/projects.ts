// SPDX-License-Identifier: AGPL-3.0-only
import { cloneWithNewIds } from '../model/copy';
import { newProject, normalizeMeta } from '../model/defaults';
import { newId, nowIso } from '../model/id';
import { mediaOf, mediaOfRaw, remapMedia } from '../model/media';
import { parseProject } from '../model/migrations';
import type { ID, Project, ProjectMeta } from '../model/types';
import { db as defaultDb, type ChalkNotesDB } from './database';

/** A stored Blob with its type. */
export interface MediaBlob {
  blob: Blob;
  mime: string;
}

/**
 * A project with its media: what a backup file carries. `assets` is keyed by the IDs the project
 * uses (wall photo, cover photo, voice notes); a missing key means that Blob is not there.
 */
export interface ProjectBundle {
  project: Project;
  assets: Record<ID, MediaBlob>;
}

/** On import, when the project ID is already on the device. */
export type ImportMode = 'replace' | 'copy';

/** Every IndexedDB access to projects goes through this repository. */
export function projectsRepo(db: ChalkNotesDB = defaultDb) {
  return {
    async create(meta: ProjectMeta): Promise<Project> {
      const project = newProject(meta);
      await db.projects.add({ id: project.id, updatedAt: project.updatedAt, doc: project });
      return project;
    },

    async get(id: ID): Promise<Project | undefined> {
      const row = await db.projects.get(id);
      return row ? parseProject(row.doc) : undefined;
    },

    /** Most recently edited first. Broken documents are reported, not hidden silently. */
    async list(): Promise<{ projects: Project[]; broken: ID[] }> {
      const rows = await db.projects.orderBy('updatedAt').reverse().toArray();
      const projects: Project[] = [];
      const broken: ID[] = [];
      for (const row of rows) {
        try {
          projects.push(parseProject(row.doc));
        } catch (err) {
          console.error('Unreadable project', row.id, err);
          broken.push(row.id);
        }
      }
      return { projects, broken };
    },

    /** Saves the whole document and stamps updatedAt. Returns the stored version. */
    async save(project: Project): Promise<Project> {
      const stored = { ...project, updatedAt: nowIso() };
      parseProject(stored); // never write an invalid document
      await db.projects.put({ id: stored.id, updatedAt: stored.updatedAt, doc: stored });
      return stored;
    },

    async updateMeta(id: ID, meta: ProjectMeta): Promise<Project> {
      return db.transaction('rw', db.projects, async () => {
        const current = await this.get(id);
        if (!current) throw new Error(`Project ${id} not found`);
        return this.save({ ...current, meta: normalizeMeta(meta) });
      });
    },

    /** Applies a pure edit to the stored project (screens outside the editor, e.g. the diary). */
    async mutate(id: ID, fn: (p: Project) => Project): Promise<Project> {
      return db.transaction('rw', db.projects, async () => {
        const current = await this.get(id);
        if (!current) throw new Error(`Project ${id} not found`);
        const next = fn(current);
        return next === current ? current : this.save(next);
      });
    },

    /** The authors named on projects saved from the community. */
    async authors(): Promise<string[]> {
      const rows = await db.projects.toArray();
      return [...new Set(rows.flatMap((r) => (r.doc as Partial<Project>).origin?.author ?? []))];
    },

    /** Takes the author's name off the saved copies where `gone` says so. Not an edit: the dates stay. */
    async dropAuthors(gone: (author: string, savedAt: string) => boolean): Promise<void> {
      await db.projects.toCollection().modify((row) => {
        const { origin } = row.doc as Partial<Project>;
        if (origin?.author && gone(origin.author, origin.at)) delete origin.author;
      });
    },

    async exists(id: ID): Promise<boolean> {
      return (await db.projects.where('id').equals(id).count()) > 0;
    },

    /** The project as stored, with the Blobs of its photos and voice notes: the input of an export. */
    async bundle(id: ID): Promise<ProjectBundle | undefined> {
      const project = await this.get(id);
      if (!project) return undefined;
      const refs = mediaOf(project);
      const assets: Record<ID, MediaBlob> = {};
      for (const row of await db.images.bulkGet(refs.images)) if (row) assets[row.id] = { blob: row.blob, mime: row.mime };
      for (const row of await db.audio.bulkGet(refs.audio)) if (row) assets[row.id] = { blob: row.blob, mime: row.mime };
      return { project, assets };
    },

    /**
     * Stores an imported project. 'replace' overwrites the project with the same ID
     * (its old media are deleted if nothing else uses them); 'copy' gives the project,
     * its betas, nodes and markers new IDs. Every photo and voice note always gets a new ID.
     * The bundle must carry every Blob the project points at (parseChalkNotesFile drops the rest).
     */
    async importBundle(bundle: ProjectBundle, mode: ImportMode, copyName?: string): Promise<Project> {
      return db.transaction('rw', [db.projects, db.images, db.audio, db.thumbs, db.uiState], async () => {
        let project = mode === 'copy' ? cloneWithNewIds(bundle.project, copyName) : bundle.project;
        const refs = mediaOf(project);
        const ids = new Map<ID, ID>();
        const blobOf = (id: ID) => {
          const asset = bundle.assets[id];
          if (!asset) throw new Error(`Imported project references media ${id} that is not in the bundle`);
          return asset;
        };
        const createdAt = nowIso();
        for (const id of refs.images) {
          const asset = blobOf(id);
          const size = imageSize(project, id);
          const next = newId();
          ids.set(id, next);
          await db.images.add({ id: next, blob: asset.blob, mime: asset.mime, ...size, createdAt });
        }
        for (const id of refs.audio) {
          if (ids.has(id)) continue;
          const asset = blobOf(id);
          const next = newId();
          ids.set(id, next);
          const durationMs = project.sessions.flatMap((s) => s.voiceNotes ?? []).find((v) => v.audioId === id)?.durationMs ?? 0;
          await db.audio.add({ id: next, blob: asset.blob, mime: asset.mime, durationMs, createdAt });
        }
        project = remapMedia(project, (id) => ids.get(id) ?? id);
        const previous = mode === 'replace' ? await db.projects.get(project.id) : undefined;
        const stored = await this.save(project);
        if (previous) {
          await db.thumbs.delete(project.id);
          await db.uiState.delete(`viewport:${project.id}`);
          await dropUnused(db, mediaOfRaw(previous.doc));
        }
        return stored;
      });
    },

    /**
     * A copy of the project with new IDs, for trying a variant of the beta. The diary
     * is not copied (it belongs to the original), and the photo is shared: images
     * are deleted only when no project references them.
     */
    async duplicate(id: ID, name: string): Promise<Project> {
      return db.transaction('rw', db.projects, async () => {
        const current = await this.get(id);
        if (!current) throw new Error(`Project ${id} not found`);
        const now = nowIso();
        return this.save({ ...cloneWithNewIds(current, name), createdAt: now, sessions: [] });
      });
    },

    /** Deletes the project and every photo and voice note only it references. */
    async remove(id: ID): Promise<void> {
      await db.transaction('rw', [db.projects, db.images, db.audio, db.thumbs, db.uiState], async () => {
        const row = await db.projects.get(id);
        await db.projects.delete(id);
        await db.thumbs.delete(id);
        await db.uiState.delete(`viewport:${id}`);
        if (row) await dropUnused(db, mediaOfRaw(row.doc));
      });
    },
  };
}

/** Pixel size of a photo the project points at (wall or cover). */
function imageSize(p: Project, imageId: ID): { width: number; height: number } {
  const bg = p.background.photo;
  if (bg?.imageId === imageId) return { width: bg.width, height: bg.height };
  const cover = p.meta.cover;
  if (cover?.kind === 'photo' && cover.imageId === imageId) return { width: cover.width, height: cover.height };
  return { width: 1, height: 1 };
}

/** Deletes those Blobs that no stored project points at any more (inside the caller's transaction). */
async function dropUnused(db: ChalkNotesDB, refs: { images: ID[]; audio: ID[] }): Promise<void> {
  if (refs.images.length === 0 && refs.audio.length === 0) return;
  const usedImages = new Set<ID>();
  const usedAudio = new Set<ID>();
  for (const r of await db.projects.toArray()) {
    const m = mediaOfRaw(r.doc);
    m.images.forEach((x) => usedImages.add(x));
    m.audio.forEach((x) => usedAudio.add(x));
  }
  await db.images.bulkDelete(refs.images.filter((x) => !usedImages.has(x)));
  await db.audio.bulkDelete(refs.audio.filter((x) => !usedAudio.has(x)));
}

export const projects = projectsRepo();
