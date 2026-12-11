import { cloneWithNewIds } from '../model/copy';
import { newProject, normalizeMeta } from '../model/defaults';
import { newId, nowIso } from '../model/id';
import { parseProject } from '../model/migrations';
import type { ID, Project, ProjectMeta } from '../model/types';
import { db as defaultDb, type ChalkNotesDB } from './database';

/** A project with its photo: what a backup file carries. */
export interface ProjectBundle {
  project: Project;
  image?: { blob: Blob; mime: string };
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

    async exists(id: ID): Promise<boolean> {
      return (await db.projects.where('id').equals(id).count()) > 0;
    },

    /** The project as stored, with its photo Blob (if any): the input of an export. */
    async bundle(id: ID): Promise<ProjectBundle | undefined> {
      const project = await this.get(id);
      if (!project) return undefined;
      const imageId = project.background.photo?.imageId;
      const row = imageId ? await db.images.get(imageId) : undefined;
      return row ? { project, image: { blob: row.blob, mime: row.mime } } : { project };
    },

    /**
     * Stores an imported project. 'replace' overwrites the project with the same ID
     * (its old photo is deleted if nothing else uses it); 'copy' gives the project,
     * its betas, nodes and markers new IDs. The photo always gets a new image ID.
     */
    async importBundle(bundle: ProjectBundle, mode: ImportMode, copyName?: string): Promise<Project> {
      return db.transaction('rw', [db.projects, db.images, db.thumbs, db.uiState], async () => {
        let project = mode === 'copy' ? cloneWithNewIds(bundle.project, copyName) : bundle.project;
        const photo = project.background.photo;
        if (photo) {
          if (!bundle.image) throw new Error('Imported project references a photo that is not in the bundle');
          const imageId = newId();
          await db.images.add({
            id: imageId,
            blob: bundle.image.blob,
            mime: bundle.image.mime,
            width: photo.width,
            height: photo.height,
            createdAt: nowIso(),
          });
          project = { ...project, background: { ...project.background, photo: { ...photo, imageId } } };
        }
        const previous = mode === 'replace' ? await db.projects.get(project.id) : undefined;
        const stored = await this.save(project);
        if (previous) {
          await db.thumbs.delete(project.id);
          await db.uiState.delete(`viewport:${project.id}`);
          const oldImageId = imageIdOf(previous.doc);
          if (oldImageId) {
            const stillUsed = (await db.projects.toArray()).some((r) => imageIdOf(r.doc) === oldImageId);
            if (!stillUsed) await db.images.delete(oldImageId);
          }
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

    /** Deletes the project and every asset only it references. */
    async remove(id: ID): Promise<void> {
      await db.transaction('rw', [db.projects, db.images, db.thumbs, db.uiState], async () => {
        const row = await db.projects.get(id);
        const imageId = imageIdOf(row?.doc);
        await db.projects.delete(id);
        await db.thumbs.delete(id);
        await db.uiState.delete(`viewport:${id}`);
        if (imageId) {
          const stillUsed = (await db.projects.toArray()).some((r) => imageIdOf(r.doc) === imageId);
          if (!stillUsed) await db.images.delete(imageId);
        }
      });
    },
  };
}

function imageIdOf(doc: unknown): ID | undefined {
  const bg = (doc as { background?: { photo?: { imageId?: unknown } } } | undefined)?.background;
  const imageId = bg?.photo?.imageId;
  return typeof imageId === 'string' ? imageId : undefined;
}

export const projects = projectsRepo();
