// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newProject } from './defaults';
import { cragOf, distinctTags, filterProjects, groupByPlace, matchesQuery, monthKey, projectStatus, recentSessions, totals } from './overview';
import type { Attempt, Project, Session } from './types';

const attempt = (result: Attempt['result']): Attempt => ({ id: crypto.randomUUID(), at: '', result, betaId: 'b' });
const session = (day: string, results: Attempt['result'][]): Session => ({
  id: crypto.randomUUID(),
  day,
  startedAt: `${day}T10:00:00.000Z`,
  attempts: results.map(attempt),
});
const project = (name: string, area: string | undefined, crag: string | undefined, sessions: Session[] = []): Project => ({
  ...newProject({ name, style: 'lead', area, crag }),
  sessions,
});

const a = project('A', 'Arco', 'Massone', [session('2026-11-28', ['fall', 'fall']), session('2026-12-03', ['fall', 'send'])]);
const b = project('B', 'Arco', 'Policromuro', [session('2026-12-05', ['fall'])]);
const c = project('C', undefined, undefined);
const d = project('D', 'Finale', 'Massone');
const all = [a, b, c, d];

describe('overview', () => {
  it('derives the status from the diary', () => {
    expect(projectStatus(a)).toBe('sent');
    expect(projectStatus(b)).toBe('open');
    expect(projectStatus(c)).toBe('open');
  });

  it('filters by status, area and crag', () => {
    expect(filterProjects(all, { status: 'sent', area: null, crag: null })).toEqual([a]);
    expect(filterProjects(all, { status: 'open', area: 'Arco', crag: null })).toEqual([b]);
    expect(filterProjects(all, { status: 'all', area: null, crag: 'Massone' })).toEqual([a, d]);
    expect(filterProjects(all, { status: 'all', area: 'Arco', crag: 'Massone' })).toEqual([a]);
    expect(filterProjects(all, { status: 'all', area: '', crag: null })).toEqual([c]);
  });

  it('groups by area then crag, biggest first and untagged last', () => {
    expect(groupByPlace(all).map((g) => [g.name, g.crags.map((c) => [c.name, c.projects.length])])).toEqual([
      ['Arco', [['Massone', 1], ['Policromuro', 1]]],
      ['Finale', [['Massone', 1]]],
      ['', [['', 1]]],
    ]);
    expect(distinctTags(all, cragOf)).toEqual(['Massone', 'Policromuro']);
  });

  it('lists the latest sessions across projects', () => {
    expect(recentSessions(all, 2).map((r) => [r.project.meta.name, r.session.day])).toEqual([
      ['B', '2026-12-05'],
      ['A', '2026-12-03'],
    ]);
  });

  it('counts totals, overall and for one month', () => {
    expect(totals(all)).toEqual({ projects: 4, sent: 1, attempts: 5, days: 3 });
    expect(totals(all, '2026-12')).toEqual({ projects: 4, sent: 1, attempts: 3, days: 2 });
    expect(totals(all, '2026-11')).toEqual({ projects: 4, sent: 0, attempts: 2, days: 1 });
    expect(monthKey(new Date(2026, 0, 9))).toBe('2026-01');
  });
});

describe('matchesQuery', () => {
  const p = newProject({ name: 'Bimbalùna', style: 'lead', grade: '7b+', area: 'Arco', crag: 'Massone' });
  it('matches every word in any field, ignoring case and accents', () => {
    expect(matchesQuery(p, '')).toBe(true);
    expect(matchesQuery(p, 'bimbaluna')).toBe(true);
    expect(matchesQuery(p, 'massone 7b')).toBe(true);
    expect(matchesQuery(p, 'ARCO  bimba')).toBe(true);
    expect(matchesQuery(p, 'finale')).toBe(false);
    expect(matchesQuery(p, 'arco finale')).toBe(false);
  });
});
