// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newBeta } from '../../../model/defaults';
import type { Marker } from '../../../model/types';
import { LINE, lineHit, lineLayout, spread } from './lineLayout';

const H = 500;
const r = LINE.badge;
const apart = 2 * r + LINE.gap;

describe('spread', () => {
  it('leaves items alone when they do not touch', () => {
    expect(spread([{ at: 100, r }, { at: 200, r }], H)).toEqual([100, 200]);
  });

  it('separates neighbours evenly around their heights', () => {
    const [a, b] = spread([{ at: 200, r }, { at: 200, r }], H) as [number, number];
    expect(b - a).toBeCloseTo(apart);
    expect((a + b) / 2).toBeCloseTo(200);
  });

  it('keeps a crowded group on screen', () => {
    const top = spread([5, 6, 7, 8].map((at) => ({ at: at + r, r })), H);
    expect(top[0]).toBeGreaterThanOrEqual(r);
    top.slice(1).forEach((y, i) => expect(y - top[i]!).toBeGreaterThanOrEqual(apart - 1e-6));
    const bottom = spread([480, 482, 484].map((at) => ({ at, r })), H);
    expect(bottom[2]).toBeLessThanOrEqual(H - r);
  });

  it('lets what is off screen stay there', () => {
    expect(spread([{ at: -80, r }, { at: 900, r }], H)).toEqual([-80, 900]);
  });
});

describe('lineLayout', () => {
  const marker = (id: string, kind: Marker['kind'], y: number) =>
    ({ id, kind, layer: ['fall', 'crux', 'note'].includes(kind) ? 'crux' : 'tactics', pos: { x: 0.3, y }, createdAt: id }) as Marker;

  it('puts every marker at its height, highest first, and skips hidden layers', () => {
    const b = newBeta();
    b.markers.push(marker('rest', 'rest', 0.8), marker('clip', 'clip', 0.5), marker('crux', 'crux', 0.2));
    const l = lineLayout(b, 0, 400, H);
    expect(l.items.map((i) => [i.marker.id, i.y])).toEqual([['crux', 80], ['clip', 200], ['rest', 320]]);
    expect(lineHit(l.items, 310)?.marker.id).toBe('rest');
    expect(lineHit(l.items, 130)).toBeNull();
    b.layers = b.layers.map((x) => ({ ...x, visible: x.kind !== 'tactics' }));
    expect(lineLayout(b, 0, 400, H).items.map((i) => i.marker.id)).toEqual(['crux']);
  });
});
