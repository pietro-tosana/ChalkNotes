import { describe, expect, it } from 'vitest';
import { newProject } from './defaults';
import { distinctPlaces, filterProjects, groupByPlace, monthKey, projectStatus, recentSessions, totals } from './overview';
import type { Attempt, Project, Session } from './types';

const attempt = (result: Attempt['result']): Attempt => ({ id: crypto.randomUUID(), at: '', result, betaId: 'b' });
const session = (day: string, results: Attempt['result'][]): Session => ({
  id: crypto.randomUUID(),
  day,
  startedAt: `${day}T10:00:00.000Z`,
  attempts: results.map(attempt),
});
const project = (name: string, crag: string | undefined, sessions: Session[] = []): Project => ({
  ...newProject({ name, style: 'lead', crag }),
  sessions,
});

const a = project('A', 'Arco', [session('2026-11-28', ['fall', 'fall']), session('2026-12-03', ['fall', 'send'])]);
const b = project('B', 'Arco', [session('2026-12-05', ['fall'])]);
const c = project('C', undefined);
const d = project('D', 'Finale');
const all = [a, b, c, d];

describe('overview', () => {
  it('derives the status from the diary', () => {
    expect(projectStatus(a)).toBe('sent');
    expect(projectStatus(b)).toBe('open');
    expect(projectStatus(c)).toBe('open');
  });

  it('filters by status and place', () => {
    expect(filterProjects(all, { status: 'sent', place: null })).toEqual([a]);
    expect(filterProjects(all, { status: 'open', place: 'Arco' })).toEqual([b]);
    expect(filterProjects(all, { status: 'all', place: '' })).toEqual([c]);
  });

  it('groups by place, biggest first and no place last', () => {
    expect(groupByPlace(all).map((g) => [g.name, g.projects.length])).toEqual([
      ['Arco', 2],
      ['Finale', 1],
      ['', 1],
    ]);
    expect(distinctPlaces(all)).toEqual(['Arco', 'Finale']);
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
