// SPDX-License-Identifier: AGPL-3.0-only
import { getLayer } from './edit';
import { getSequence, type SequenceStep } from './sequence';
import type { Beta, ID, NPoint } from './types';

/**
 * Playback ("mental rehearsal"): the beta's sequence lit up one step at a time.
 * Everything here is derived from the document and pure; the timer and the
 * current step index live in the UI store.
 */

export type PlaybackSpeed = 'slow' | 'normal' | 'fast';
export const SPEEDS: readonly PlaybackSpeed[] = ['slow', 'normal', 'fast'];

const SPEED_FACTOR: Record<PlaybackSpeed, number> = { slow: 1.6, normal: 1, fast: 0.6 };

/** Base time on screen, in ms at normal speed. */
export const STEP_MS = { move: 1600, tactic: 1800, breath: 3000 } as const;
/** Extra reading time per character of note, capped. */
export const NOTE_MS_PER_CHAR = 45;
export const NOTE_MS_MAX = 3500;

/**
 * Steps to play, following the visible layers: tactical steps only when the
 * tactics layer is shown, moves only when the movement layer is shown.
 */
export function playbackSteps(beta: Beta): SequenceStep[] {
  const moves = getLayer(beta, 'movement').visible;
  const tactics = getLayer(beta, 'tactics').visible;
  return getSequence(beta).filter((s) => (s.kind === 'move' ? moves : tactics));
}

/**
 * Notes shown for a step: the marker's note, or the holds' in order and then those of the crux layer
 * (crux, fall, note) tied to that move, which light up with it.
 */
export function stepNotes(step: SequenceStep, beta: Beta): string[] {
  const tied = step.kind === 'move' && getLayer(beta, 'crux').visible ? beta.markers.filter((m) => m.layer === 'crux' && m.move === step.move) : [];
  const notes = step.kind === 'move' ? [...step.nodes, ...tied].map((n) => n.note) : [step.marker.note];
  return notes.map((n) => n?.trim()).filter((n): n is string => !!n);
}

/** How long a step stays lit. Notes add reading time; a breath lasts longer. */
export function stepDuration(step: SequenceStep, speed: PlaybackSpeed, beta: Beta): number {
  const base =
    step.kind === 'move' ? STEP_MS.move : step.marker.kind === 'breath' ? STEP_MS.breath : STEP_MS.tactic;
  const chars = stepNotes(step, beta).reduce((sum, n) => sum + n.length, 0);
  const reading = Math.min(NOTE_MS_MAX, chars * NOTE_MS_PER_CHAR);
  return Math.round((base + reading) * SPEED_FACTOR[speed]);
}

/** Ids of the items a step lights up. */
export function stepItemIds(step: SequenceStep): ID[] {
  return step.kind === 'move' ? step.nodes.map((n) => n.id) : [step.marker.id];
}

export type ItemPhase = 'done' | 'active' | 'future';

export interface PlaybackFrame {
  /**
   * Phase of every node and tactical marker in the sequence, and of crux markers
   * tied to a played move (they light up with it). Items not listed are drawn as 'done'.
   */
  phase: Map<ID, ItemPhase>;
  /** Move being played, or the last move already played during a tactical step (0 before the first move). */
  move: number;
}

/** What the canvas shows at step `index`: played items dimmed, the current one lit, the rest faded out. */
export function playbackFrame(beta: Beta, steps: SequenceStep[], index: number): PlaybackFrame {
  const phase = new Map<ID, ItemPhase>();
  const movePhase = new Map<number, ItemPhase>();
  let move = 0;
  // A matched hold is in two steps: it takes the brightest phase of the two (active > done > future).
  const rank: Record<ItemPhase, number> = { future: 0, done: 1, active: 2 };
  steps.forEach((s, i) => {
    const p: ItemPhase = i < index ? 'done' : i === index ? 'active' : 'future';
    for (const id of stepItemIds(s)) {
      const was = phase.get(id);
      if (!was || rank[p] > rank[was]) phase.set(id, p);
    }
    if (s.kind === 'move') {
      movePhase.set(s.move, p);
      if (i <= index) move = s.move;
    }
  });
  for (const m of beta.markers) {
    const p = m.layer === 'crux' && m.move !== undefined ? movePhase.get(m.move) : undefined;
    if (p) phase.set(m.id, p);
  }
  return { phase, move };
}

/** Index of the step that contains an item, or -1. */
export function stepIndexOf(steps: SequenceStep[], id: ID): number {
  return steps.findIndex((s) => stepItemIds(s).includes(id));
}

/** Normalized bounding box of a step's items (a single point for a marker). */
export function stepBounds(step: SequenceStep): { min: NPoint; max: NPoint } {
  const points = step.kind === 'move' ? step.nodes.map((n) => n.pos) : [step.marker.pos];
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    min: { x: Math.min(...xs), y: Math.min(...ys) },
    max: { x: Math.max(...xs), y: Math.max(...ys) },
  };
}
