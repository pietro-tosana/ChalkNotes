// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import type { Side } from '../../../model/extend';
import { screenToWorld } from '../../../model/geometry';
import { idle, step, type GestureEffect, type GestureEvent, type GestureState } from './gestureMachine';

const config = { tapSlop: 8, limits: { min: 0.5, max: 4 } };
const v0 = { x: 0, y: 0, scale: 1 };

/** Runs events, feeding back committed viewports like the view does. */
function run(events: GestureEvent[], start: GestureState = idle) {
  let state = start;
  let viewport = v0;
  const effects: GestureEffect[] = [];
  for (const e of events) {
    const r = step(state, e, viewport, config);
    state = r.state;
    for (const fx of r.effects) {
      effects.push(fx);
      if (fx.type === 'commit') viewport = fx.viewport;
    }
  }
  return { state, effects, viewport };
}

const down = (id: number, x: number, y: number, target?: string, edges?: Side[], shrinkEdges?: Side[]): GestureEvent => ({
  type: 'down',
  id,
  p: { x, y },
  target,
  edges,
  shrinkEdges,
});
const move = (id: number, x: number, y: number): GestureEvent => ({ type: 'move', id, p: { x, y } });
const up = (id: number, x: number, y: number): GestureEvent => ({ type: 'up', id, p: { x, y } });

describe('gestureMachine', () => {
  it('a short press is a tap, fired on up', () => {
    const pressed = run([down(1, 10, 10)]);
    expect(pressed.effects).toEqual([]);
    const r = run([down(1, 10, 10), move(1, 15, 13), up(1, 15, 13)]);
    expect(r.effects).toEqual([{ type: 'tap', p: { x: 15, y: 13 } }]);
    expect(r.state).toEqual(idle);
  });

  it('a move over the slop is a pan, committed on up, without a tap', () => {
    const r = run([down(1, 10, 10), move(1, 30, 10), move(1, 40, 50), up(1, 40, 50)]);
    expect(r.effects.some((e) => e.type === 'tap')).toBe(false);
    expect(r.effects.at(-1)).toEqual({ type: 'commit', viewport: { x: 30, y: 40, scale: 1 } });
  });

  it('the pan follows the finger exactly from where it went down', () => {
    const r = run([down(1, 10, 10), move(1, 19, 10)]);
    expect(r.effects).toEqual([{ type: 'transform', viewport: { x: 9, y: 0, scale: 1 } }]);
  });

  it('a second finger cancels the pending tap and pinches', () => {
    const r = run([down(1, 100, 100), down(2, 200, 100), move(2, 300, 100), up(1, 100, 100), up(2, 300, 100)]);
    expect(r.effects.some((e) => e.type === 'tap')).toBe(false);
    const commit = r.effects.at(-1);
    expect(commit?.type).toBe('commit');
    expect(r.viewport.scale).toBe(2);
  });

  it('pinch keeps the world point under the midpoint', () => {
    const r = run([down(1, 100, 100), down(2, 200, 100), move(1, 50, 100), move(2, 250, 100)]);
    const last = r.effects.at(-1);
    if (last?.type !== 'transform') throw new Error('expected transform');
    expect(last.viewport.scale).toBe(2);
    expect(screenToWorld({ x: 150, y: 100 }, last.viewport)).toEqual({ x: 150, y: 100 });
  });

  it('clamps the pinch scale', () => {
    const r = run([down(1, 100, 100), down(2, 110, 100), move(2, 1000, 100)]);
    const last = r.effects.at(-1);
    expect(last?.type === 'transform' && last.viewport.scale).toBe(4);
  });

  it('after a pinch the remaining finger pans and never taps', () => {
    const r = run([down(1, 100, 100), down(2, 200, 100), up(2, 200, 100), move(1, 102, 100), up(1, 102, 100)]);
    expect(r.effects.some((e) => e.type === 'tap')).toBe(false);
    expect(r.effects.at(-1)).toEqual({ type: 'commit', viewport: { x: 2, y: 0, scale: 1 } });
  });

  it('a third finger is ignored during a pinch', () => {
    const r = run([down(1, 100, 100), down(2, 200, 100), down(3, 0, 0), move(3, 500, 500)]);
    expect(r.state.kind).toBe('pinch');
    expect(r.effects).toEqual([]);
  });

  it('a cancelled press does not tap', () => {
    const r = run([down(1, 10, 10), { type: 'cancel', id: 1 }]);
    expect(r.effects).toEqual([]);
    expect(r.state).toEqual(idle);
  });

  it('a second finger during a pan starts a pinch from the current view', () => {
    const r = run([down(1, 0, 0), move(1, 50, 0), down(2, 150, 0)]);
    expect(r.state.kind).toBe('pinch');
    if (r.state.kind === 'pinch') expect(r.state.viewport).toEqual({ x: 50, y: 0, scale: 1 });
  });

  it('a press on an item drags it, relative to the start', () => {
    const r = run([down(1, 100, 100, 'n1'), move(1, 105, 100), move(1, 130, 90), up(1, 130, 90)]);
    expect(r.effects).toEqual([
      { type: 'drag', target: 'n1', dx: 30, dy: -10 },
      { type: 'dragEnd', target: 'n1' },
    ]);
    expect(r.viewport).toEqual(v0);
  });

  it('a short press on an item is still a tap', () => {
    const r = run([down(1, 100, 100, 'n1'), up(1, 102, 100)]);
    expect(r.effects).toEqual([{ type: 'tap', p: { x: 102, y: 100 } }]);
  });

  it('a second finger cancels a drag and pinches', () => {
    const r = run([down(1, 100, 100, 'n1'), move(1, 140, 100), down(2, 300, 100)]);
    expect(r.effects.at(-1)).toEqual({ type: 'dragCancel', target: 'n1' });
    expect(r.state.kind).toBe('pinch');
  });

  it('a cancelled drag puts the item back', () => {
    const r = run([down(1, 100, 100, 'n1'), move(1, 140, 100), { type: 'cancel', id: 1 }]);
    expect(r.effects.at(-1)).toEqual({ type: 'dragCancel', target: 'n1' });
  });
});

describe('gestureMachine: sheet edges', () => {
  it('pulling a sheet edge outwards stretches it, and reports the pull on release', () => {
    const r = run([down(1, 100, 500, undefined, ['bottom']), move(1, 102, 520), move(1, 110, 600), up(1, 110, 620)]);
    expect(r.effects).toEqual([
      { type: 'stretch', side: 'bottom', pull: 20 },
      { type: 'stretch', side: 'bottom', pull: 100 },
      { type: 'stretchEnd', side: 'bottom', pull: 120 },
    ]);
    expect(r.viewport).toEqual(v0);
  });

  it('moving inwards from an edge is a normal pan', () => {
    const r = run([down(1, 100, 500, undefined, ['bottom']), move(1, 100, 470), up(1, 100, 470)]);
    expect(r.effects.at(-1)).toEqual({ type: 'commit', viewport: { x: 0, y: -30, scale: 1 } });
  });

  it('moving along an edge is a normal pan', () => {
    const r = run([down(1, 100, 500, undefined, ['bottom']), move(1, 140, 505), up(1, 140, 505)]);
    expect(r.effects.some((e) => e.type === 'stretch')).toBe(false);
    expect(r.effects.at(-1)?.type).toBe('commit');
  });

  it('at a corner the edge pulled the most wins', () => {
    const r = run([down(1, 400, 500, undefined, ['bottom', 'right']), move(1, 430, 510)]);
    expect(r.effects).toEqual([{ type: 'stretch', side: 'right', pull: 30 }]);
  });

  it('pushing back past the start clamps the pull to 0', () => {
    const r = run([down(1, 100, 100, undefined, ['top']), move(1, 100, 60), move(1, 100, 130)]);
    expect(r.effects.at(-1)).toEqual({ type: 'stretch', side: 'top', pull: 0 });
  });

  it('pushing a shrinkable edge inwards stretches it inwards', () => {
    const r = run([down(1, 100, 500, undefined, ['bottom'], ['bottom']), move(1, 102, 480), move(1, 100, 400), up(1, 100, 380)]);
    expect(r.effects).toEqual([
      { type: 'stretch', side: 'bottom', pull: 20, inward: true },
      { type: 'stretch', side: 'bottom', pull: 100, inward: true },
      { type: 'stretchEnd', side: 'bottom', pull: 120, inward: true },
    ]);
    expect(r.viewport).toEqual(v0);
  });

  it('an edge that can only shrink still pans outwards', () => {
    const r = run([down(1, 100, 500, undefined, undefined, ['bottom']), move(1, 100, 530), up(1, 100, 530)]);
    expect(r.effects.at(-1)).toEqual({ type: 'commit', viewport: { x: 0, y: 30, scale: 1 } });
  });

  it('a second finger cancels an inward stretch too', () => {
    const r = run([down(1, 100, 100, undefined, [], ['left']), move(1, 140, 100), down(2, 300, 300)]);
    expect(r.effects.at(-1)).toEqual({ type: 'stretchCancel', side: 'left', inward: true });
  });

  it('a second finger cancels the stretch and pinches', () => {
    const r = run([down(1, 100, 500, undefined, ['bottom']), move(1, 100, 560), down(2, 300, 300)]);
    expect(r.effects.at(-1)).toEqual({ type: 'stretchCancel', side: 'bottom' });
    expect(r.state.kind).toBe('pinch');
  });

  it('an item under the finger wins over the edge', () => {
    const r = run([down(1, 100, 500, 'n1', ['bottom']), move(1, 100, 560)]);
    expect(r.effects).toEqual([{ type: 'drag', target: 'n1', dx: 0, dy: 60 }]);
  });

  it('a short press on an edge is still a tap', () => {
    const r = run([down(1, 100, 500, undefined, ['bottom']), up(1, 100, 503)]);
    expect(r.effects).toEqual([{ type: 'tap', p: { x: 100, y: 503 } }]);
  });
});
