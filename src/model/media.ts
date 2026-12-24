// SPDX-License-Identifier: AGPL-3.0-only
import type { ID, Project } from './types';

/**
 * The Blobs a project points at, outside the document: photos (the wall's and the cover's, in the
 * Dexie `images` table) and voice notes (the `audio` table). An export carries all of them.
 */
export interface MediaRefs {
  images: ID[];
  audio: ID[];
}

export function mediaOf(p: Project): MediaRefs {
  const images: ID[] = [];
  if (p.background.photo) images.push(p.background.photo.imageId);
  if (p.meta.cover?.kind === 'photo' && !images.includes(p.meta.cover.imageId)) images.push(p.meta.cover.imageId);
  const audio = p.sessions.flatMap((s) => (s.voiceNotes ?? []).map((v) => v.audioId));
  return { images, audio };
}

/**
 * The same, read from a stored row without validating it (garbage collection must never delete
 * what a document still points at, even one that no longer parses).
 */
export function mediaOfRaw(doc: unknown): MediaRefs {
  const images: ID[] = [];
  const audio: ID[] = [];
  const d = doc as
    | {
        background?: { photo?: { imageId?: unknown } };
        meta?: { cover?: { kind?: unknown; imageId?: unknown } };
        sessions?: unknown;
      }
    | undefined;
  const bg = d?.background?.photo?.imageId;
  if (typeof bg === 'string') images.push(bg);
  const cover = d?.meta?.cover;
  if (cover?.kind === 'photo' && typeof cover.imageId === 'string') images.push(cover.imageId);
  if (Array.isArray(d?.sessions)) {
    for (const s of d.sessions as { voiceNotes?: unknown }[]) {
      if (!Array.isArray(s?.voiceNotes)) continue;
      for (const v of s.voiceNotes as { audioId?: unknown }[]) if (typeof v?.audioId === 'string') audio.push(v.audioId);
    }
  }
  return { images, audio };
}

/** The project with every media ID replaced through `map` (IDs not in the map stay). */
export function remapMedia(p: Project, map: (id: ID) => ID): Project {
  const bg = p.background.photo;
  const cover = p.meta.cover;
  return {
    ...p,
    meta: cover?.kind === 'photo' ? { ...p.meta, cover: { ...cover, imageId: map(cover.imageId) } } : p.meta,
    background: bg ? { ...p.background, photo: { ...bg, imageId: map(bg.imageId) } } : p.background,
    sessions: p.sessions.map((s) =>
      s.voiceNotes ? { ...s, voiceNotes: s.voiceNotes.map((v) => ({ ...v, audioId: map(v.audioId) })) } : s,
    ),
  };
}
