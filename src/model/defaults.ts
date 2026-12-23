// SPDX-License-Identifier: AGPL-3.0-only
import { newId, nowIso } from './id';
import {
  SCHEMA_VERSION,
  type Background,
  type Beta,
  type Layer,
  type PhotoAdjustments,
  type Project,
  type ProjectMeta,
} from './types';

/** Portrait wall, the common case for a phone photo of a route. */
export const DEFAULT_ASPECT_RATIO = 3 / 4;
/** Grid cell of a new blueprint sheet, as a fraction of its width. */
export const DEFAULT_CELL_SIZE = 0.05;

export const DEFAULT_PHOTO_ADJUST: PhotoAdjustments = {
  grayscale: true,
  contrast: 30,
  brightness: 0,
};

export function defaultLayers(): Layer[] {
  return [
    { kind: 'movement', visible: true, locked: false, opacity: 1 },
    { kind: 'tactics', visible: true, locked: false, opacity: 1 },
    { kind: 'crux', visible: true, locked: false, opacity: 1 },
  ];
}

export function defaultBackground(): Background {
  return {
    mode: 'blueprint',
    aspectRatio: DEFAULT_ASPECT_RATIO,
    blueprint: { pattern: 'grid', cellSize: DEFAULT_CELL_SIZE, sides: true },
  };
}

export function newBeta(name = 'Il mio beta'): Beta {
  return {
    id: newId(),
    name,
    layers: defaultLayers(),
    nodes: [],
    markers: [],
    numbering: 'auto',
  };
}

export function newProject(meta: ProjectMeta): Project {
  const beta = newBeta();
  const now = nowIso();
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    createdAt: now,
    updatedAt: now,
    meta: normalizeMeta(meta),
    background: defaultBackground(),
    betas: [beta],
    activeBetaId: beta.id,
    sessions: [],
  };
}

/** Trims text fields and drops empty optional ones, so stored data stays clean. */
export function normalizeMeta(meta: ProjectMeta): ProjectMeta {
  const opt = (s?: string) => {
    const t = s?.trim();
    return t ? t : undefined;
  };
  const out: ProjectMeta = { name: meta.name.trim(), style: meta.style };
  const grade = opt(meta.grade);
  const area = opt(meta.area);
  const crag = opt(meta.crag);
  const sector = opt(meta.sector);
  if (grade) out.grade = grade;
  if (area) out.area = area;
  if (crag) out.crag = crag;
  if (sector) out.sector = sector;
  if (meta.location && (meta.location.refs.length > 0 || meta.location.lat !== undefined)) out.location = meta.location;
  if (meta.cover && (meta.cover.kind === 'photo' || meta.cover.emoji.trim())) {
    out.cover = meta.cover.kind === 'emoji' ? { kind: 'emoji', emoji: meta.cover.emoji.trim() } : meta.cover;
  }
  return out;
}
