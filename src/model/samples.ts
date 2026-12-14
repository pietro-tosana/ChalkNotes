import type { Strings } from '../i18n/en';
import { defaultLayers, DEFAULT_CELL_SIZE } from './defaults';
import { newId } from './id';
import { dayKey } from './log';
import {
  SCHEMA_VERSION,
  type Attempt,
  type BetaNode,
  type CruxKind,
  type FallReason,
  type ID,
  type PhotoAdjustments,
  type HoldType,
  type Limb,
  type Marker,
  type Project,
  type ProjectMeta,
  type RockKind,
  type Session,
  type TacticalKind,
} from './types';

/**
 * The example projects every climber finds in the library: two boulders on their photos
 * (Burden of Dreams, Kosterlitz) and a route on the blueprint with every jam (Cobra Crack), with
 * markers and diary days, so every screen has something to show. Cobra Crack's beta is made up
 * (a note on the wall says so). Built fresh each time with new IDs; the notes come in the
 * language of the UI.
 */
export type SampleTexts = Strings['samples'];

type N = [limb: Limb, hold: HoldType, x: number, y: number, move: number, note?: string, match?: number];
type M =
  | ['tactics', TacticalKind, x: number, y: number, afterMove: number, note?: string]
  | ['crux', CruxKind, x: number, y: number, move: number, note?: string];
/**
 * A diary day: `daysAgo` (before `now`) or a fixed local `day` ("YYYY-MM-DD", a real story), its
 * note and its attempts (the move of a fall, or 'send').
 */
type D = ({ daysAgo: number } | { day: string }) & { note?: string; attempts: ({ fell: number; reason?: FallReason; note?: string } | 'send')[] };

export interface Sample {
  meta: ProjectMeta;
  aspectRatio: number;
  rock?: RockKind;
  /** A wall photo shipped with the app; the sample opens on it when it could be stored. */
  photo?: { width: number; height: number; adjust: PhotoAdjustments };
  nodes: N[];
  markers: M[];
  days: D[];
}

export function burdenOfDreams(s: SampleTexts): Sample {
  return {
    meta: { name: 'Burden of Dreams', grade: '9A', style: 'boulder', area: 'Finland', location: { refs: [], lat: 60.37, lon: 25.78 } },
    aspectRatio: 3 / 4,
    rock: 'boulders',
    // A photo of the boulder (src/assets/samples), in colour.
    photo: { width: 399, height: 501, adjust: { grayscale: false, contrast: 30, brightness: 0 } },
    nodes: [
      ['LF', 'microcrimp', 0.372, 0.79, 1],
      ['RF', 'microcrimp', 0.55, 0.766, 1],
      ['RH', 'microcrimp', 0.545, 0.597, 2, undefined, 4],
      ['RH', 'crimp', 0.512, 0.382, 8, undefined, 9],
      ['RF', 'heel-hook', 0.71, 0.37, 10],
      ['LH', 'microcrimp', 0.389, 0.689, 1],
      ['RH', 'microcrimp', 0.513, 0.704, 1],
      ['RF', 'knob', 0.696, 0.702, 3],
      ['RH', 'crimp', 0.455, 0.515, 5, undefined, 6],
      ['RF', 'microcrimp', 0.588, 0.598, 7],
      ['LH', 'jug', 0.605, 0.332, 10, undefined, 11],
    ],
    markers: [
      ['crux', 'fall', 0.347, 0.701, 1],
      ['crux', 'crux', 0.332, 0.596, 2],
      ['tactics', 'breath', 0.399, 0.433, 9],
      ['tactics', 'anchor', 0.488, 0.311, 11],
    ],
    days: [{ daysAgo: 1, note: s.bodDay, attempts: [{ fell: 1, reason: 'foot-slip', note: s.bodTry1 }, { fell: 8, reason: 'head', note: s.bodTry2 }] }],
  };
}

export function cobraCrack(s: SampleTexts): Sample {
  return {
    meta: {
      name: 'Cobra Crack',
      grade: '8c',
      style: 'lead',
      area: 'Squamish',
      crag: 'The Chief',
      location: { refs: [], lat: 49.684, lon: -123.137 },
      cover: { kind: 'emoji', emoji: '🐍' },
    },
    // A long route: a sheet twice as tall as it is wide.
    aspectRatio: 1 / 2,
    rock: 'granite',
    nodes: [
      ['LH', 'crack', 0.41, 0.84, 1, s.ccStart],
      ['RH', 'crack', 0.428, 0.8, 1],
      ['LF', 'foot-jam', 0.392, 0.95, 1],
      ['RF', 'smear', 0.572, 0.95, 1],
      ['RH', 'fist-jam', 0.446, 0.73, 2, s.ccFist],
      ['LF', 'foot-jam', 0.41, 0.87, 3],
      ['LH', 'crack', 0.464, 0.66, 4],
      ['RF', 'foot-jam', 0.446, 0.8, 5],
      ['RH', 'finger-jam', 0.5, 0.58, 6, s.ccFingers],
      ['LH', 'finger-jam', 0.518, 0.52, 7],
      ['LF', 'knee-bar', 0.446, 0.6, 8, s.ccKnee],
      ['RH', 'finger-jam', 0.554, 0.44, 9],
      ['RF', 'foot-jam', 0.5, 0.6, 10],
      ['LH', 'finger-jam', 0.572, 0.37, 11],
      ['RH', 'finger-jam', 0.608, 0.3, 12],
      ['LF', 'smear', 0.374, 0.47, 13],
      ['LH', 'finger-jam', 0.626, 0.23, 14],
      ['RF', 'foot-jam', 0.554, 0.42, 15],
      ['RH', 'jug', 0.698, 0.14, 16],
      ['LH', 'jug', 0.59, 0.11, 17],
    ],
    markers: [
      ['tactics', 'clip', 0.24, 0.77, 3, s.ccGear],
      ['tactics', 'clip', 0.8, 0.55, 7],
      ['tactics', 'rest', 0.2, 0.63, 8, s.ccRest],
      ['tactics', 'clip', 0.26, 0.4, 11],
      ['tactics', 'clip', 0.3, 0.22, 14],
      ['tactics', 'anchor', 0.66, 0.05, 17],
      ['crux', 'crux', 0.86, 0.37, 12, s.ccCrux],
      ['crux', 'fall', 0.84, 0.27, 12],
      ['crux', 'note', 0.18, 0.1, 1, s.example],
    ],
    days: [{ daysAgo: 5, note: s.ccDay, attempts: [{ fell: 9, reason: 'pump' }, { fell: 12, reason: 'pump', note: s.ccFall }] }],
  };
}

export function kosterlitz(s: SampleTexts): Sample {
  return {
    meta: {
      name: 'Kosterlitz',
      grade: '6B',
      style: 'boulder',
      area: 'Valle Orco',
      crag: 'Sergent',
      location: { refs: [], lat: 45.457, lon: 7.3 },
    },
    aspectRatio: 4 / 3,
    photo: { width: 588, height: 441, adjust: { grayscale: false, contrast: 3, brightness: 0 } },
    nodes: [
      ['LH', 'crack', 0.458, 0.712, 1],
      ['RH', 'crack', 0.452, 0.616, 2],
      ['LF', 'foot-jam', 0.466, 0.782, 3],
      ['LH', 'crack', 0.457, 0.511, 5],
      ['RH', 'crack', 0.453, 0.442, 7],
      ['LH', 'crack', 0.467, 0.323, 8],
      ['RH', 'crack', 0.469, 0.205, 9],
      ['LH', 'jug', 0.481, 0.112, 10, undefined, 11],
      ['RF', 'foot-jam', 0.447, 0.666, 4],
      ['LF', 'foot-jam', 0.446, 0.559, 6],
      ['RF', 'foot-jam', 0.46, 0.397, 10],
    ],
    markers: [['crux', 'fall', 0.394, 0.217, 9]],
    days: [
      { day: '2020-10-31', attempts: [{ fell: 2, reason: 'missed-hold', note: s.koTry1 }] },
      { day: '2021-09-30', attempts: [{ fell: 7, reason: 'head', note: s.koTry2 }] },
      { day: '2022-05-30', attempts: [{ fell: 7, reason: 'pump', note: s.koTry3 }] },
      { day: '2022-09-29', note: s.koDay4, attempts: [{ fell: 9, reason: 'other', note: s.koTry4 }] },
      { day: '2025-05-30', note: s.koDay5, attempts: ['send'] },
    ],
  };
}

/**
 * Builds a sample into a project: new IDs, dates counted back from `now`. `photoId` is its wall
 * photo once stored in the `images` table; without it the sample is drawn on the blueprint.
 */
export function buildSample(sample: Sample, now = new Date(), photoId?: ID): Project {
  const created = new Date(now.getTime() - 14 * 86_400_000);
  // Items keep the order they are listed in (the sequence sorts a move's nodes by creation).
  let tick = 0;
  const stamp = () => new Date(created.getTime() + 1000 * tick++).toISOString();
  const nodes: BetaNode[] = sample.nodes.map(([limb, hold, x, y, move, note, match]) => ({
    id: newId(),
    limb,
    hold,
    pos: { x, y },
    move,
    ...(match !== undefined ? { match } : {}),
    ...(note ? { note } : {}),
    createdAt: stamp(),
  }));
  const markers: Marker[] = sample.markers.map((m) => {
    const base = { id: newId(), pos: { x: m[2], y: m[3] }, ...(m[5] ? { note: m[5] } : {}), createdAt: stamp() };
    return m[0] === 'tactics' ? { ...base, layer: 'tactics', kind: m[1], afterMove: m[4] } : { ...base, layer: 'crux', kind: m[1], move: m[4] };
  });
  const betaId = newId();
  // The hold of a fall: the node that opens that move (a hand if there is one).
  const nodeAt = (move: number) =>
    nodes.find((n) => n.move === move && (n.limb === 'LH' || n.limb === 'RH')) ?? nodes.find((n) => n.move === move);
  const sessions: Session[] = sample.days.map((d) => {
    const day =
      'day' in d
        ? new Date(Number(d.day.slice(0, 4)), Number(d.day.slice(5, 7)) - 1, Number(d.day.slice(8, 10)), 19, 0, 0)
        : new Date(now.getFullYear(), now.getMonth(), now.getDate() - d.daysAgo, 16, 0, 0);
    const attempts: Attempt[] = d.attempts.map((a, i) => {
      const at = new Date(day.getTime() + i * 12 * 60_000).toISOString();
      if (a === 'send') return { id: newId(), at, result: 'send', betaId };
      const node = nodeAt(a.fell);
      return {
        id: newId(),
        at,
        result: 'fall',
        betaId,
        ...(node ? { fellAtNodeId: node.id } : {}),
        fellAtMove: a.fell,
        ...(a.reason ? { reason: a.reason } : {}),
        ...(a.note ? { note: a.note } : {}),
      };
    });
    return { id: newId(), day: dayKey(day), startedAt: day.toISOString(), ...(d.note ? { note: d.note } : {}), attempts };
  });
  const stamped = now.toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    createdAt: created.toISOString(),
    updatedAt: stamped,
    meta: sample.meta,
    background: {
      mode: sample.photo && photoId ? 'photo' : 'blueprint',
      aspectRatio: sample.aspectRatio,
      ...(sample.photo && photoId ? { photo: { imageId: photoId, ...sample.photo } } : {}),
      blueprint: { pattern: 'grid', cellSize: DEFAULT_CELL_SIZE, sides: true, ...(sample.rock ? { rock: sample.rock } : {}) },
    },
    betas: [{ id: betaId, name: 'Beta', layers: defaultLayers(), nodes, markers, numbering: 'auto' }],
    activeBetaId: betaId,
    sessions,
  };
}

/** The examples, by a stable key: what a device was already offered is remembered by key. */
export const SAMPLES = {
  burden: burdenOfDreams,
  cobra: cobraCrack,
  kosterlitz,
} as const satisfies Record<string, (s: SampleTexts) => Sample>;
export type SampleKey = keyof typeof SAMPLES;
export const SAMPLE_KEYS = Object.keys(SAMPLES) as SampleKey[];

/**
 * The examples asked for (all by default), in this order. `photoIds`: the wall photos already
 * stored for them; a sample whose photo is missing is drawn on the blueprint.
 */
export function sampleProjects(
  texts: SampleTexts,
  now = new Date(),
  photoIds: Partial<Record<SampleKey, ID>> = {},
  keys: readonly SampleKey[] = SAMPLE_KEYS,
): Project[] {
  return keys.map((k) => buildSample(SAMPLES[k](texts), now, photoIds[k]));
}

const SAMPLE_NAMES = ['Burden of Dreams', 'Cobra Crack', 'Kosterlitz'];

/** One of the example projects (by name: the climber may have renamed or deleted them). */
export const isExample = (p: Project): boolean => SAMPLE_NAMES.includes(p.meta.name);

/** The key of the example a project name belongs to. */
export const sampleKeyOf = (name: unknown): SampleKey | undefined => {
  const i = typeof name === 'string' ? SAMPLE_NAMES.indexOf(name) : -1;
  return i >= 0 ? SAMPLE_KEYS[i] : undefined;
};
