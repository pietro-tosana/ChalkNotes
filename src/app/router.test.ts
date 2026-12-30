// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { parseHash } from './router';

describe('parseHash', () => {
  it('maps hashes to routes', () => {
    expect(parseHash('')).toEqual({ name: 'tab', tab: 'home' });
    expect(parseHash('#/')).toEqual({ name: 'tab', tab: 'home' });
    expect(parseHash('#/projects')).toEqual({ name: 'tab', tab: 'projects' });
    expect(parseHash('#/explore/')).toEqual({ name: 'tab', tab: 'explore' });
    expect(parseHash('#/profile')).toEqual({ name: 'tab', tab: 'profile' });
    expect(parseHash('#/boh')).toEqual({ name: 'tab', tab: 'home' });
    expect(parseHash('#/p/abc-123')).toEqual({ name: 'editor', projectId: 'abc-123', log: false });
    expect(parseHash('#/p/abc-123?log')).toEqual({ name: 'editor', projectId: 'abc-123', log: true });
    expect(parseHash('#/p/abc-123/diary')).toEqual({ name: 'journal', projectId: 'abc-123' });
    expect(parseHash('#/p/')).toEqual({ name: 'tab', tab: 'home' });
    expect(parseHash('#/b/1ab_C-9')).toEqual({ name: 'shared', payload: '1ab_C-9' });
    // A cut link is still a shared beta: its screen says what is wrong.
    expect(parseHash('#/b/')).toEqual({ name: 'shared', payload: '' });
  });

  it('still opens the Italian paths of the first versions', () => {
    expect(parseHash('#/progetti')).toEqual({ name: 'tab', tab: 'projects' });
    expect(parseHash('#/esplora/')).toEqual({ name: 'tab', tab: 'explore' });
    expect(parseHash('#/profilo')).toEqual({ name: 'tab', tab: 'profile' });
    expect(parseHash('#/p/abc-123?registra')).toEqual({ name: 'editor', projectId: 'abc-123', log: true });
    expect(parseHash('#/p/abc-123/diario')).toEqual({ name: 'journal', projectId: 'abc-123' });
  });
});
