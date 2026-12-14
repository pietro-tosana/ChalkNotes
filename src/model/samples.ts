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
 * The example projects a new climber finds in the library: one boulder and one route, drawn on
 * the blueprint with holds of every kind, markers and a few diary days, so every screen has
 * something to show. The betas are made up to show the app, not the real sequences (a note on
 * the wall says so). Built fresh each time with new IDs, dated from `now`; the notes come in
 * the language of the UI.
 */
export type SampleTexts = Strings['samples'];

type N = [limb: Limb, hold: HoldType, x: number, y: number, move: number, note?: string, match?: number];
type M =
  | ['tactics', TacticalKind, x: number, y: number, afterMove: number, note?: string]
  | ['crux', CruxKind, x: number, y: number, move: number, note?: string];
/** A diary day: days before `now`, its note and its attempts (the move of a fall, or 'send'). */
type D = { daysAgo: number; note?: string; attempts: ({ fell: number; reason?: FallReason; note?: string } | 'send')[] };

interface Sample {
  meta: ProjectMeta;
  aspectRatio: number;
  rock: RockKind;
  nodes: N[];
  markers: M[];
  days: D[];
}

export function burdenOfDreams(s: SampleTexts): Sample {
  return {
    meta: {
      name: 'Burden of Dreams',
      grade: '9A',
      style: 'boulder',
      area: 'Lappnor',
      crag: 'Lappnor',
      location: { refs: [], lat: 60.37, lon: 25.78 },
    },
    aspectRatio: 3 / 4,
    rock: 'granite',
    nodes: [
      ['LH', 'crimp', 0.36, 0.7, 1, s.bodStart],
      ['RH', 'crimp', 0.53, 0.67, 1],
      ['LF', 'smear', 0.3, 0.9, 1],
      ['RF', 'microcrimp', 0.6, 0.88, 1],
      ['RF', 'heel-hook', 0.66, 0.7, 2, s.bodHeel],
      ['LH', 'microcrimp', 0.4, 0.52, 3],
      ['LF', 'crimp', 0.37, 0.77, 4],
      ['RH', 'microcrimp', 0.57, 0.42, 5, s.bodCrux],
      ['LH', 'gaston', 0.45, 0.33, 6],
      ['RF', 'toe-hook', 0.68, 0.5, 7],
      ['RH', 'sloper', 0.6, 0.22, 8],
      ['LH', 'jug', 0.48, 0.1, 9, s.bodTop, 10],
    ],
    markers: [
      ['tactics', 'breath', 0.2, 0.6, 4, s.bodBreath],
      ['crux', 'crux', 0.7, 0.47, 5, s.bodCruxMarker],
      ['crux', 'fall', 0.68, 0.35, 5],
      ['crux', 'fall', 0.69, 0.2, 8],
      ['crux', 'note', 0.18, 0.22, 1, s.example],
    ],
    days: [
      { daysAgo: 9, note: s.bodDay1, attempts: [{ fell: 3, reason: 'missed-hold' }, { fell: 5, reason: 'sequence' }, { fell: 5, reason: 'missed-hold' }] },
      { daysAgo: 2, note: s.bodDay2, attempts: [{ fell: 5, reason: 'foot-slip' }, { fell: 8, reason: 'missed-hold', note: s.bodFall }] },
    ],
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

/** Builds a sample into a project: new IDs, dates counted back from `now`. */
export function buildSample(sample: Sample, now = new Date()): Project {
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
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d.daysAgo, 16, 0, 0);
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
      mode: 'blueprint',
      aspectRatio: sample.aspectRatio,
      blueprint: { pattern: 'grid', cellSize: DEFAULT_CELL_SIZE, sides: true, rock: sample.rock },
    },
    betas: [{ id: betaId, name: 'Beta', layers: defaultLayers(), nodes, markers, numbering: 'auto' }],
    activeBetaId: betaId,
    sessions,
  };
}

/** Both examples, the boulder first. */
export function sampleProjects(texts: SampleTexts, now = new Date()): Project[] {
  return [buildSample(burdenOfDreams(texts), now), buildSample(cobraCrack(texts), now)];
}

const SAMPLE_NAMES = ['Burden of Dreams', 'Cobra Crack'];

/** One of the example projects (by name: the climber may have renamed or deleted them). */
export const isExample = (p: Project): boolean => SAMPLE_NAMES.includes(p.meta.name);
