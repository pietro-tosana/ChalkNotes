// SPDX-License-Identifier: AGPL-3.0-only
import { t } from '../i18n';
import { newId, nowIso } from '../model/id';
import { parseProject } from '../model/migrations';
import { SAMPLE_KEYS, SAMPLES, sampleKeyOf, sampleProjects, type SampleKey } from '../model/samples';
import type { ID, Project } from '../model/types';
import { getOnboarding, markSamplesOffered } from '../store/onboarding';
import { db as defaultDb, type ChalkNotesDB } from './database';

/**
 * The wall photos of the examples, shipped with the app (and precached, so they load offline):
 * `import url from '../assets/samples/<name>.jpg'` and list it under the sample's key. None ships
 * for now: every example is drawn on the blueprint until the owner adds a photo of their own.
 */
const PHOTO_URLS: Partial<Record<SampleKey, string>> = {};

export type PhotoLoader = (key: SampleKey) => Promise<Blob | null>;

export const fetchSamplePhoto: PhotoLoader = async (key) => {
  const url = PHOTO_URLS[key];
  if (!url) return null;
  try {
    const res = await fetch(url);
    return res.ok ? await res.blob() : null;
  } catch {
    return null;
  }
};

const MINUTE = 60_000;

/**
 * Stores example projects (all by default, new IDs each time), in the language of the UI, in the
 * order given. Their photos go to the `images` table like any wall photo; one that cannot be
 * loaded leaves its sample on the blueprint. In an empty library the first example is the most
 * recent (Home continues it); in a library with projects they all go to the bottom, so the
 * climber's own work stays first.
 */
export async function addSampleProjects(
  db: ChalkNotesDB = defaultDb,
  now = new Date(),
  loadPhoto: PhotoLoader = fetchSamplePhoto,
  keys: readonly SampleKey[] = SAMPLE_KEYS,
): Promise<Project[]> {
  if (keys.length === 0) return [];
  const photos = new Map<SampleKey, { id: ID; blob: Blob; width: number; height: number }>();
  for (const key of keys) {
    const size = SAMPLES[key](t.samples).photo;
    const blob = size ? await loadPhoto(key) : null;
    if (blob && size) photos.set(key, { id: newId(), blob, width: size.width, height: size.height });
  }
  const photoIds = Object.fromEntries([...photos].map(([k, p]) => [k, p.id]));
  const oldest = (await db.projects.orderBy('updatedAt').first())?.updatedAt;
  const top = oldest ? Math.min(new Date(oldest).getTime() - MINUTE, now.getTime()) : now.getTime();
  const list = sampleProjects(t.samples, now, photoIds, keys).map((p, i) =>
    parseProject({ ...p, updatedAt: new Date(top - i * MINUTE).toISOString() }),
  );
  await db.transaction('rw', [db.projects, db.images], async () => {
    for (const p of photos.values()) {
      await db.images.add({ id: p.id, blob: p.blob, mime: p.blob.type || 'image/jpeg', width: p.width, height: p.height, createdAt: nowIso() });
    }
    await db.projects.bulkAdd(list.map((p) => ({ id: p.id, updatedAt: p.updatedAt, doc: p })));
  });
  return list;
}

/**
 * At start, adds the examples this device has not had yet, whatever is already in the library:
 * each one once, so deleting it does not bring it back (Profile › Help does). A device that went
 * through Beta 2 has no record of which ones it got: it gets those it does not hold by name.
 */
export async function seedSamplesOnce(db: ChalkNotesDB = defaultDb, loadPhoto?: PhotoLoader): Promise<void> {
  const state = getOnboarding();
  let missing: SampleKey[];
  if (state.offered) missing = SAMPLE_KEYS.filter((k) => !state.offered!.includes(k));
  else if (state.samples) {
    const held = new Set((await db.projects.toArray()).map((row) => sampleKeyOf((row.doc as { meta?: { name?: unknown } } | null)?.meta?.name)));
    missing = SAMPLE_KEYS.filter((k) => !held.has(k));
  } else missing = SAMPLE_KEYS;
  if (missing.length > 0) await addSampleProjects(db, new Date(), loadPhoto, missing);
  markSamplesOffered(SAMPLE_KEYS);
}
