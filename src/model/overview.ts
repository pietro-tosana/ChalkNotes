// SPDX-License-Identifier: AGPL-3.0-only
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
  /** Area tag; '' = projects without an area; null = any. */
  area: string | null;
  /** Crag tag; '' = projects without a crag; null = any. */
  crag: string | null;
}

export const NO_FILTER: ProjectFilter = { status: 'all', area: null, crag: null };

const tag = (s?: string) => s?.trim() ?? '';
export const areaOf = (p: Project) => tag(p.meta.area);
export const cragOf = (p: Project) => tag(p.meta.crag);

export function filterProjects(list: Project[], f: ProjectFilter): Project[] {
  return list.filter(
    (p) =>
      (f.status === 'all' || projectStatus(p) === f.status) &&
      (f.area === null || areaOf(p) === f.area) &&
      (f.crag === null || cragOf(p) === f.crag),
  );
}

/** Lowercase, without accents: "Bimbalùna" matches "bimbaluna". */
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Free-text search over name, grade, area, crag and sector. A blank query matches everything. */
export function matchesQuery(p: Project, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([p.meta.name, p.meta.grade, p.meta.area, p.meta.crag, p.meta.sector].filter(Boolean).join(' '));
  return words.every((w) => hay.includes(w));
}

/** Distinct non-empty values of a tag, sorted for display. */
export function distinctTags(list: Project[], of: (p: Project) => string): string[] {
  return [...new Set(list.map(of).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
}

export interface Group {
  /** '' groups the projects without the tag. */
  name: string;
  projects: Project[];
}

/** Groups by a tag, the biggest group first, the untagged group last. */
export function groupBy(list: Project[], of: (p: Project) => string): Group[] {
  const groups = new Map<string, Project[]>();
  for (const p of list) {
    const key = of(p);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups]
    .map(([name, projects]) => ({ name, projects }))
    .sort((a, b) => {
      if (!a.name !== !b.name) return a.name ? -1 : 1;
      return b.projects.length - a.projects.length || a.name.localeCompare(b.name, 'it');
    });
}

export interface AreaGroup extends Group {
  crags: Group[];
}

/** Area → crag → projects: the "places" of the Explore tab. */
export function groupByPlace(list: Project[]): AreaGroup[] {
  return groupBy(list, areaOf).map((area) => ({ ...area, crags: groupBy(area.projects, cragOf) }));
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
