import { NOTE_MAX } from './edit';
import { newId } from './id';
import type { Attempt, AttemptResult, Beta, FallReason, ID, Project, Session } from './types';

/**
 * Pure edits and derived views of the attempt log (sessions and attempts).
 * Like edit.ts, every function returns a new document, or the same object when
 * nothing changes.
 */

export const FALL_REASONS: readonly FallReason[] = ['foot-slip', 'missed-hold', 'pump', 'sequence', 'head', 'other'];

/** Local calendar day "YYYY-MM-DD" (not UTC: an evening session must not land on tomorrow). */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function sessionOfDay(p: Project, day: string): Session | undefined {
  return p.sessions.find((s) => s.day === day);
}

export interface AttemptInput {
  result: AttemptResult;
  betaId: ID;
  fellAtNodeId?: ID;
  fellAtMove?: number;
  reason?: FallReason;
  note?: string;
}

const cleanNote = (note?: string) => {
  const t = note?.trim().slice(0, NOTE_MAX);
  return t ? t : undefined;
};

/** Builds an attempt without undefined fields (they would not survive a JSON round trip). */
function makeAttempt(input: AttemptInput, id: ID, at: string): Attempt {
  const a: Attempt = { id, at, result: input.result, betaId: input.betaId };
  if (input.result === 'fall') {
    if (input.fellAtNodeId) a.fellAtNodeId = input.fellAtNodeId;
    if (input.fellAtMove) a.fellAtMove = input.fellAtMove;
    if (input.reason) a.reason = input.reason;
  }
  const note = cleanNote(input.note);
  if (note) a.note = note;
  return a;
}

/** Logs an attempt in the session of `now`'s day, starting that session if needed. */
export function addAttempt(p: Project, input: AttemptInput, now = new Date(), id: ID = newId()): Project {
  const day = dayKey(now);
  const at = now.toISOString();
  const attempt = makeAttempt(input, id, at);
  const existing = sessionOfDay(p, day);
  if (existing) {
    return {
      ...p,
      sessions: p.sessions.map((s) => (s === existing ? { ...s, attempts: [...s.attempts, attempt] } : s)),
    };
  }
  const session: Session = { id: newId(), day, startedAt: at, attempts: [attempt] };
  // Sessions stay in day order even if the clock was wrong once.
  const sessions = [...p.sessions, session].sort((a, b) => a.day.localeCompare(b.day));
  return { ...p, sessions };
}

export type AttemptPatch = Partial<Pick<AttemptInput, 'result' | 'fellAtNodeId' | 'fellAtMove' | 'reason' | 'note'>>;

/** Changes an attempt. Setting `fellAtNodeId` / `reason` to undefined clears it. */
export function updateAttempt(p: Project, id: ID, patch: AttemptPatch): Project {
  let changed = false;
  const sessions = p.sessions.map((s) => {
    if (!s.attempts.some((a) => a.id === id)) return s;
    return {
      ...s,
      attempts: s.attempts.map((a) => {
        if (a.id !== id) return a;
        changed = true;
        const merged: AttemptInput = {
          result: a.result,
          betaId: a.betaId,
          fellAtNodeId: a.fellAtNodeId,
          fellAtMove: a.fellAtMove,
          reason: a.reason,
          note: a.note,
          ...patch,
        };
        return makeAttempt(merged, a.id, a.at);
      }),
    };
  });
  return changed ? { ...p, sessions } : p;
}

/** Removes an attempt; a session left empty goes too. */
export function deleteAttempt(p: Project, id: ID): Project {
  if (!p.sessions.some((s) => s.attempts.some((a) => a.id === id))) return p;
  const sessions = p.sessions
    .map((s) => ({ ...s, attempts: s.attempts.filter((a) => a.id !== id) }))
    .filter((s) => s.attempts.length > 0);
  return { ...p, sessions };
}

/** Move where the climber fell: the hold's current move, else the number saved with the attempt. */
export function attemptMove(beta: Beta | undefined, a: Attempt): number | undefined {
  if (a.result !== 'fall') return undefined;
  const node = a.fellAtNodeId ? beta?.nodes.find((n) => n.id === a.fellAtNodeId) : undefined;
  return node?.move ?? a.fellAtMove;
}

/** Total attempts on the project, across sessions. */
export function attemptCount(p: Project): number {
  return p.sessions.reduce((n, s) => n + s.attempts.length, 0);
}
