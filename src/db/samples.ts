import { t } from '../i18n';
import { parseProject } from '../model/migrations';
import { sampleProjects } from '../model/samples';
import type { Project } from '../model/types';
import { getOnboarding, markSamplesOffered } from '../store/onboarding';
import { db as defaultDb, type ChalkNotesDB } from './database';

/** Stores the two example projects (new IDs each time), in the language of the UI. */
export async function addSampleProjects(db: ChalkNotesDB = defaultDb, now = new Date()): Promise<Project[]> {
  // The boulder is the most recent one, so it is the one Home offers to continue.
  const [boulder, route] = sampleProjects(t.samples, now);
  const list = [boulder!, { ...route!, updatedAt: new Date(now.getTime() - 60_000).toISOString() }].map((p) => parseProject(p));
  await db.projects.bulkAdd(list.map((p) => ({ id: p.id, updatedAt: p.updatedAt, doc: p })));
  return list;
}

/**
 * At the first start on this device, a library with nothing in it gets the examples, so the app
 * opens on something to try. Only once: deleting them does not bring them back (Profile › Help
 * does), and a device that already has projects is left as it is.
 */
export async function seedSamplesOnce(db: ChalkNotesDB = defaultDb): Promise<void> {
  if (getOnboarding().samples) return;
  if ((await db.projects.count()) === 0) await addSampleProjects(db);
  markSamplesOffered();
}
