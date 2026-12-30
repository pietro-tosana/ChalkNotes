// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import type { PublicBeta } from '../../community/protocol';
import { byRoute } from './routes';

const beta = (id: string, over: Partial<PublicBeta>): PublicBeta => ({
  id,
  author: id,
  payload: '',
  name: 'Fessura',
  style: 'lead',
  moves: 3,
  notes: false,
  place: { key: 'k', name: 'Sergent', lat: 45, lon: 7 },
  thanks: 0,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

describe('byRoute', () => {
  it('puts the betas of a route together, the most thanked first, with the usual name and grade', () => {
    const groups = byRoute([
      beta('a', { name: 'fessura', grade: '6b' }),
      beta('b', { grade: '6c', thanks: 3 }),
      beta('c', { grade: '6c' }),
      beta('d', { name: 'Fessura', style: 'boulder' }),
      beta('e', { name: 'Diedro' }),
    ]);
    expect(groups.map((g) => [g.name, g.grade, g.betas.map((b) => b.id)])).toEqual([
      ['Diedro', undefined, ['e']],
      ['Fessura', '6c', ['b', 'a', 'c']],
      ['Fessura', undefined, ['d']],
    ]);
  });
});
