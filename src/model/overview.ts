import { logStats } from './log';
import type { Project, Session } from './types';

/**
 * Views across all projects for the Home, My projects, Explore and Profile tabs.
 * Pure and derived on the fly: nothing here is stored.
 */

export type ProjectStatus = 'open' | 'sent';

/** A project is "sent" (closed) once a send is in its diary. */
export function projectStatus(p: Project): ProjectStatus {
  return p.sessions.some((s) => s.attempts.some((a) => a.result === 'send')) ? 'sent' : 'open';
}

export interface ProjectFilter {
  status: ProjectStatus | 'all';
  /** Crag name; null = any crag. */
  place: string | null;
}

export const NO_FILTER: ProjectFilter = { status: 'all', place: null };

export function filterProjects(list: Project[], f: ProjectFilter): Project[] {
  return list.filter(
    (p) => (f.status === 'all' || projectStatus(p) === f.status) && (f.place === null || placeOf(p) === f.place),
  );
}

/** The place a project is grouped under ('' when it has none). */
export function placeOf(p: Project): string {
  return p.meta.crag?.trim() ?? '';
}

export interface Place {
  /** '' groups the projects without a place. */
  name: string;
  projects: Project[];
}

/** Projects grouped by place, the biggest group first, "no place" last. */
export function groupByPlace(list: Project[]): Place[] {
  const groups = new Map<string, Project[]>();
  for (const p of list) {
    const key = placeOf(p);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups]
    .map(([name, projects]) => ({ name, projects }))
    .sort((a, b) => {
      if (!a.name !== !b.name) return a.name ? -1 : 1;
      return b.projects.length - a.projects.length || a.name.localeCompare(b.name, 'it');
    });
}

/** Distinct non-empty values, sorted for display. */
export function distinctPlaces(list: Project[]): string[] {
  return [...new Set(list.map(placeOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
}

export interface RecentSession {
  project: Project;
  session: Session;
}

/** The latest climbing days across all projects, newest first. */
export function recentSessions(list: Project[], limit = 5): RecentSession[] {
  return list
    .flatMap((project) => project.sessions.map((session) => ({ project, session })))
    .sort((a, b) => b.session.day.localeCompare(a.session.day) || b.session.startedAt.localeCompare(a.session.startedAt))
    .slice(0, limit);
}

export interface Totals {
  projects: number;
  sent: number;
  attempts: number;
  /** Distinct calendar days with at least one attempt, on any project. */
  days: number;
}

/**
 * Totals over all projects. With `month` ("YYYY-MM") only that month counts:
 * attempts and days in it, and projects whose first send fell in it.
 */
export function totals(list: Project[], month?: string): Totals {
  const inMonth = (day: string) => !month || day.startsWith(`${month}-`);
  const days = new Set<string>();
  let attempts = 0;
  let sent = 0;
  for (const p of list) {
    for (const s of p.sessions) {
      if (!inMonth(s.day) || s.attempts.length === 0) continue;
      days.add(s.day);
      attempts += s.attempts.length;
    }
    const first = logStats(p).firstSendDay;
    if (first && inMonth(first)) sent++;
  }
  return { projects: list.length, sent, attempts, days: days.size };
}

/** "YYYY-MM" of a local date. */
export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}
