import { attemptMove } from '../../../model/log';
import type { Attempt, Project } from '../../../model/types';
import { t } from '../../../i18n/it';

/** "caduto sulla mossa 12 · Piede scivolato", "top!" … */
export function attemptText(project: Project, a: Attempt): string {
  if (a.result === 'send') return t.log.sent[project.meta.style];
  const beta = project.betas.find((b) => b.id === a.betaId);
  const move = attemptMove(beta, a);
  return [move ? t.log.fellAt(move) : t.log.fell, a.reason && t.log.reasons[a.reason]].filter(Boolean).join(' · ');
}
