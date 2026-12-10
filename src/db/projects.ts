import { newProject, normalizeMeta } from '../model/defaults';
import { nowIso } from '../model/id';
import { parseProject } from '../model/migrations';
import type { ID, Project, ProjectMeta } from '../model/types';
import { db as defaultDb, type ChalkNotesDB } from './database';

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
