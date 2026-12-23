// SPDX-License-Identifier: AGPL-3.0-only
import { attemptMove } from '../../../model/log';
import type { Attempt, Project } from '../../../model/types';
import { dateLocale, t } from '../../../i18n';

/** "fell on move 12 · Foot slipped", "topped!" … */
export function attemptText(project: Project, a: Attempt): string {
  if (a.result === 'send') return t.log.sent[project.meta.style];
  const beta = project.betas.find((b) => b.id === a.betaId);
  const move = attemptMove(beta, a);
  return [move ? t.log.fellAt(move) : t.log.fell, a.reason && t.log.reasons[a.reason]].filter(Boolean).join(' · ');
}

/** "Thu 11 Dec" from a "YYYY-MM-DD" day key (local, no time zone shift). */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "10:24" */
export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' });
}
