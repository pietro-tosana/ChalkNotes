// SPDX-License-Identifier: AGPL-3.0-only
import type { MediaBlob, ProjectBundle } from '../../db/projects';
import { mediaOf } from '../../model/media';
import { parseProject, ProjectParseError } from '../../model/migrations';
import { fileEnvelopeSchema } from '../../model/schema';
import { FILE_FORMAT, SCHEMA_VERSION, type ChalkNotesFile, type ID, type Project } from '../../model/types';
import { t } from '../../i18n';
import { base64ToBlob, blobToBase64 } from './base64';

/**
 * The `.chalknotes.json` backup file: the project document plus its photos (wall, cover) and
 * voice notes in base64, so one file is enough to rebuild the project on another device.
 */

export const FILE_EXTENSION = '.chalknotes.json';
export const FILE_MIME = 'application/json';

export class ProjectFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProjectFileError';
  }
}

export async function toChalkNotesFile(bundle: ProjectBundle, now = new Date()): Promise<ChalkNotesFile> {
  const { project } = bundle;
  const assets: ChalkNotesFile['assets'] = {};
  const refs = mediaOf(project);
  for (const id of [...refs.images, ...refs.audio]) {
    const asset = bundle.assets[id];
    if (asset && !assets[id]) assets[id] = { mime: asset.mime, base64: await blobToBase64(asset.blob) };
  }
  return { format: FILE_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), project, assets };
}

export function serializeFile(file: ChalkNotesFile): string {
  return JSON.stringify(file);
}

/** "Bimbaluna 7b+" → "bimbaluna-7b-2026-12-10.chalknotes.json" (ASCII only: safe on every OS). */
export function exportFileName(project: Project, now = new Date(), ext = FILE_EXTENSION): string {
  const slug = [project.meta.name, project.meta.grade]
    .filter(Boolean)
    .join(' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `${slug || 'project'}-${date}${ext}`;
}

/**
 * Reads a backup file. The project goes through parseProject (migrations + zod) like
 * everything that comes from outside. A Blob whose data is missing or unreadable does not
 * block the import: without its wall photo the project falls back to the blueprint, without
 * its cover photo it shows the drawing, and a voice note without its sound is left out.
 */
export interface ParsedFile extends ProjectBundle {
  /** The project had a photo but the file did not carry a readable copy of it. */
  photoMissing?: boolean;
  /** A cover photo or a voice note was not in the file (left out). */
  mediaMissing?: boolean;
}

export function parseChalkNotesFile(text: string): ParsedFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFileError(t.io.notJson);
  }
  const envelope = fileEnvelopeSchema.safeParse(raw);
  if (!envelope.success) throw new ProjectFileError(t.io.notChalkNotes);

  let project: Project;
  try {
    project = parseProject(envelope.data.project);
  } catch (err) {
    throw new ProjectFileError(err instanceof ProjectParseError && err.kind === 'newer' ? t.io.newerVersion : t.io.invalid);
  }

  const assets: Record<ID, MediaBlob> = {};
  const read = (id: ID, kind: 'image/' | 'audio/'): boolean => {
    if (assets[id]) return true;
    const asset = envelope.data.assets[id];
    if (!asset || !asset.mime.startsWith(kind)) return false;
    try {
      assets[id] = { blob: base64ToBlob(asset.base64, asset.mime), mime: asset.mime };
      return true;
    } catch {
      return false; // corrupted base64
    }
  };

  let photoMissing = false;
  let mediaMissing = false;
  const photo = project.background.photo;
  if (photo && !read(photo.imageId, 'image/')) {
    const { photo: _dropped, ...background } = project.background;
    void _dropped;
    project = { ...project, background: { ...background, mode: 'blueprint' } };
    photoMissing = true;
  }
  const cover = project.meta.cover;
  if (cover?.kind === 'photo' && !read(cover.imageId, 'image/')) {
    const { cover: _dropped, ...meta } = project.meta;
    void _dropped;
    project = { ...project, meta };
    mediaMissing = true;
  }
  if (project.sessions.some((s) => s.voiceNotes?.length)) {
    project = {
      ...project,
      sessions: project.sessions.map((s) => {
        if (!s.voiceNotes) return s;
        const kept = s.voiceNotes.filter((v) => read(v.audioId, 'audio/'));
        if (kept.length === s.voiceNotes.length) return s;
        mediaMissing = true;
        const { voiceNotes: _dropped, ...rest } = s;
        void _dropped;
        return kept.length > 0 ? { ...rest, voiceNotes: kept } : rest;
      }),
    };
  }
  return { project, assets, ...(photoMissing ? { photoMissing } : {}), ...(mediaMissing ? { mediaMissing } : {}) };
}
