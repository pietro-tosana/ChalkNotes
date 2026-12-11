import type { ProjectBundle } from '../../db/projects';
import { parseProject, ProjectParseError } from '../../model/migrations';
import { fileEnvelopeSchema } from '../../model/schema';
import { FILE_FORMAT, SCHEMA_VERSION, type ChalkNotesFile, type Project } from '../../model/types';
import { t } from '../../i18n';
import { base64ToBlob, blobToBase64 } from './base64';

/**
 * The `.chalknotes.json` backup file: the project document plus its photo in base64,
 * so one file is enough to rebuild the project on another device.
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
  const { project, image } = bundle;
  const assets: ChalkNotesFile['assets'] = {};
  const imageId = project.background.photo?.imageId;
  if (imageId && image) {
    assets[imageId] = { mime: image.mime, base64: await blobToBase64(image.blob) };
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
 * everything that comes from outside. A photo whose data is missing or unreadable
 * does not block the import: the project falls back to the blueprint.
 */
export interface ParsedFile extends ProjectBundle {
  /** The project had a photo but the file did not carry a readable copy of it. */
  photoMissing?: boolean;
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

  const photo = project.background.photo;
  if (!photo) return { project };
  const asset = envelope.data.assets[photo.imageId];
  if (asset && asset.mime.startsWith('image/')) {
    try {
      return { project, image: { blob: base64ToBlob(asset.base64, asset.mime), mime: asset.mime } };
    } catch {
      // Corrupted base64: fall through and drop the photo.
    }
  }
  const { photo: _dropped, ...background } = project.background;
  void _dropped;
  return { project: { ...project, background: { ...background, mode: 'blueprint' } }, photoMissing: true };
}
