import burdenPhotoUrl from '../assets/samples/burden-of-dreams.jpg';
import { t } from '../i18n';
import { newId, nowIso } from '../model/id';
import { parseProject } from '../model/migrations';
import { burdenOfDreams, sampleProjects } from '../model/samples';
import type { ID, Project } from '../model/types';
import { getOnboarding, markSamplesOffered } from '../store/onboarding';
import { db as defaultDb, type ChalkNotesDB } from './database';

/** The boulder's wall photo, shipped with the app (and precached, so it loads offline too). */
export async function fetchSamplePhoto(): Promise<Blob | null> {
  try {
    const res = await fetch(burdenPhotoUrl);
    return res.ok ? await res.blob() : null;
  } catch {
    return null;
  }
}

/**
 * Stores the two example projects (new IDs each time), in the language of the UI. The boulder's
 * photo goes to the `images` table like any wall photo; if it cannot be loaded, the boulder is
 * drawn on the blueprint instead.
 */
export async function addSampleProjects(
  db: ChalkNotesDB = defaultDb,
  now = new Date(),
  loadPhoto: () => Promise<Blob | null> = fetchSamplePhoto,
): Promise<Project[]> {
  const photo = await loadPhoto();
  const size = burdenOfDreams(t.samples).photo;
  const photoId: ID | undefined = photo && size ? newId() : undefined;
  // The boulder is the most recent one, so it is the one Home offers to continue.
  const [boulder, route] = sampleProjects(t.samples, now, photoId);
  const list = [boulder!, { ...route!, updatedAt: new Date(now.getTime() - 60_000).toISOString() }].map((p) => parseProject(p));
  await db.transaction('rw', [db.projects, db.images], async () => {
    if (photo && size && photoId) {
      await db.images.add({ id: photoId, blob: photo, mime: photo.type || 'image/jpeg', width: size.width, height: size.height, createdAt: nowIso() });
    }
    await db.projects.bulkAdd(list.map((p) => ({ id: p.id, updatedAt: p.updatedAt, doc: p })));
  });
  return list;
}

/**
 * At the first start on this device, a library with nothing in it gets the examples, so the app
 * opens on something to try. Only once: deleting them does not bring them back (Profile › Help
 * does), and a device that already has projects is left as it is.
 */
export async function seedSamplesOnce(db: ChalkNotesDB = defaultDb, loadPhoto?: () => Promise<Blob | null>): Promise<void> {
  if (getOnboarding().samples) return;
  if ((await db.projects.count()) === 0) await addSampleProjects(db, new Date(), loadPhoto);
  markSamplesOffered();
}
