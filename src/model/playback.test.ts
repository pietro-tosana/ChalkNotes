// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newProject } from './defaults';
import { activeBeta, addMarker, addNode, setLayer, updateMarker, updateNode } from './edit';
import {
  playbackFrame,
  playbackSteps,
  stepBounds,
  stepDuration,
  stepIndexOf,
  stepNotes,
  STEP_MS,
  NOTE_MS_MAX,
} from './playback';
import type { Project } from './types';

/** 1: LH a, 2: RH b + LF c, clip after 1, breath after 2, fall on move 2. */
function sample(): Project {
  let p = newProject({ name: 'A', style: 'lead' });
  p = addNode(p, 'LH', { x: 0.2, y: 0.8 }, 'a');
  p = addMarker(p, 'clip', { x: 0.3, y: 0.6 }, 'clip');
  p = addNode(p, 'RH', { x: 0.6, y: 0.4 }, 'b');
  p = addNode(p, 'LF', { x: 0.3, y: 0.9 }, 'c');
  p = updateNode(p, 'c', { move: 2 });
  p = addMarker(p, 'breath', { x: 0.5, y: 0.5 }, 'breath');
  p = addMarker(p, 'fall', { x: 0.6, y: 0.3 }, 'fall');
  p = addMarker(p, 'note', { x: 0.1, y: 0.1 }, 'loose');
  p = updateMarker(p, 'loose', { move: 0 });
  return p;
}

describe('playback', () => {
  it('plays moves with the tactics in between', () => {
    const steps = playbackSteps(activeBeta(sample()));
    expect(steps.map((s) => (s.kind === 'move' ? s.move : s.marker.kind))).toEqual([1, 'clip', 2, 'breath']);
  });

  it('follows the visible layers', () => {
    const noTactics = setLayer(sample(), 'tactics', { visible: false });
    expect(playbackSteps(activeBeta(noTactics)).map((s) => s.kind)).toEqual(['move', 'move']);
    const noMoves = setLayer(sample(), 'movement', { visible: false });
    expect(playbackSteps(activeBeta(noMoves)).map((s) => s.kind)).toEqual(['tactic', 'tactic']);
  });

  it('marks done, active and future items; crux markers follow their move', () => {
    const beta = activeBeta(sample());
    const steps = playbackSteps(beta);
    const f = playbackFrame(beta, steps, 2);
    expect(f.move).toBe(2);
    expect(Object.fromEntries(f.phase)).toEqual({
      a: 'done',
      clip: 'done',
      b: 'active',
      c: 'active',
      breath: 'future',
      fall: 'active',
    });
    const before = playbackFrame(beta, steps, 1);
    expect(before.move).toBe(1);
    expect(before.phase.get('fall')).toBe('future');
    expect(before.phase.has('loose')).toBe(false);
  });

  it('lights a matched hold with each hand, and keeps it lit between the two', () => {
    let p = newProject({ name: 'A', style: 'boulder' });
    p = addNode(p, 'LH', { x: 0.2, y: 0.8 }, 'a');
    p = addNode(p, 'RH', { x: 0.5, y: 0.5 }, 'b');
    p = updateNode(p, 'a', { match: 3 });
    const beta = activeBeta(p);
    const steps = playbackSteps(beta);
    expect(steps.map((s) => (s.kind === 'move' ? s.nodes.map((n) => n.id).join('') : ''))).toEqual(['a', 'b', 'a']);
    expect(playbackFrame(beta, steps, 0).phase.get('a')).toBe('active');
    expect(playbackFrame(beta, steps, 1).phase.get('a')).toBe('done');
    expect(playbackFrame(beta, steps, 2).phase.get('a')).toBe('active');
  });

  it('gives breaths and notes more time, scaled by speed', () => {
    const beta = activeBeta(sample());
    const steps = playbackSteps(beta);
    expect(stepDuration(steps[0]!, 'normal', beta)).toBe(STEP_MS.move);
    expect(stepDuration(steps[3]!, 'normal', beta)).toBe(STEP_MS.breath);
    expect(stepDuration(steps[0]!, 'slow', beta)).toBeGreaterThan(stepDuration(steps[0]!, 'normal', beta));
    expect(stepDuration(steps[0]!, 'fast', beta)).toBeLessThan(stepDuration(steps[0]!, 'normal', beta));

    const noted = updateNode(sample(), 'a', { note: 'x'.repeat(140) });
    const step = playbackSteps(activeBeta(noted))[0]!;
    expect(stepNotes(step, activeBeta(noted))).toHaveLength(1);
    expect(stepDuration(step, 'normal', activeBeta(noted))).toBe(STEP_MS.move + NOTE_MS_MAX);
  });

  it('reads the notes of the crux layer with their move, unless it is hidden', () => {
    let p = updateNode(sample(), 'b', { note: 'thumb catch' });
    p = updateMarker(p, 'fall', { note: 'the foot pops here' });
    const notesOf = (q: Project) => playbackSteps(activeBeta(q)).map((s) => stepNotes(s, activeBeta(q)));
    expect(notesOf(p)).toEqual([[], [], ['thumb catch', 'the foot pops here'], []]);
    expect(notesOf(setLayer(p, 'crux', { visible: false }))[2]).toEqual(['thumb catch']);
  });

  it('finds the step of an item and the bounds of a step', () => {
    const steps = playbackSteps(activeBeta(sample()));
    expect(stepIndexOf(steps, 'c')).toBe(2);
    expect(stepIndexOf(steps, 'fall')).toBe(-1);
    expect(stepBounds(steps[2]!)).toEqual({ min: { x: 0.3, y: 0.4 }, max: { x: 0.6, y: 0.9 } });
  });
});
