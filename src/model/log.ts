// SPDX-License-Identifier: AGPL-3.0-only
import { NOTE_MAX } from './edit';
import { newId } from './id';
import type { Attempt, AttemptResult, Beta, FallReason, ID, Project, Session, VoiceNote } from './types';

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

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A moment on `day` ("YYYY-MM-DD", local) at the time of day of `clock`: logging on a past day
 * keeps the order of the attempts logged now. No day (or a malformed one) = `clock` itself.
 */
export function atDay(day: string | null | undefined, clock = new Date()): Date {
  if (!day || !DAY_RE.test(day)) return clock;
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, clock.getHours(), clock.getMinutes(), clock.getSeconds(), clock.getMilliseconds());
}

export function sessionOfDay(p: Project, day: string): Session | undefined {
  return p.sessions.find((s) => s.day === day);
}

/** Why a fall happened: listed reasons and the climber's own, in any combination. */
export type FallCauses = Pick<Attempt, 'reasons' | 'ownReasons'>;

/** Longest reason in the climber's own words: it has to fit a button. */
export const OWN_REASON_MAX = 40;

const reasonKey = (text: string) => text.toLocaleLowerCase();

/** Same reason, whatever the capitals ("Cold hands" = "cold hands"). */
export const sameReason = (a: string, b: string) => reasonKey(a) === reasonKey(b);

const cleanReason = (text: string) => text.trim().replace(/\s+/g, ' ').slice(0, OWN_REASON_MAX).trim();

export function toggleReason(c: FallCauses, reason: FallReason): FallCauses {
  const had = c.reasons ?? [];
  return { ...c, reasons: had.includes(reason) ? had.filter((r) => r !== reason) : [...had, reason] };
}

export function toggleOwnReason(c: FallCauses, text: string): FallCauses {
  const had = c.ownReasons ?? [];
  const rest = had.filter((r) => !sameReason(r, text));
  return { ...c, ownReasons: rest.length < had.length ? rest : [...had, text] };
}

/** Names the unnamed 'other': the climber's own words take its place. Blank text changes nothing. */
export function addOwnReason(c: FallCauses, text: string): FallCauses {
  const own = cleanReason(text);
  if (!own) return c;
  const had = c.ownReasons ?? [];
  return {
    reasons: c.reasons?.filter((r) => r !== 'other'),
    ownReasons: had.some((r) => sameReason(r, own)) ? had : [...had, own],
  };
}

/**
 * The climber's own reasons found in these projects, most used first. They are derived from the
 * attempts, never stored as a list: one that no attempt uses any more (a typo) is gone.
 */
export function ownReasonsOf(all: readonly Project[]): string[] {
  const found = new Map<string, { text: string; count: number }>();
  for (const p of all) {
    for (const s of p.sessions) {
      for (const text of s.attempts.flatMap((a) => a.ownReasons ?? [])) {
        const known = found.get(reasonKey(text));
        if (known) known.count++;
        else found.set(reasonKey(text), { text, count: 1 });
      }
    }
  }
  return [...found.values()].sort((a, b) => b.count - a.count).map((r) => r.text);
}

export interface AttemptInput extends FallCauses {
  result: AttemptResult;
  betaId: ID;
  fellAtNodeId?: ID;
  fellAtMove?: number;
  note?: string;
}

/** Kept as typed (a note being edited may end with a space); blank means no note. */
const cleanNote = (note?: string) => {
  const t = note?.slice(0, NOTE_MAX);
  return t && t.trim() ? t : undefined;
};

/** Builds an attempt without undefined fields (they would not survive a JSON round trip). */
function makeAttempt(input: AttemptInput, id: ID, at: string): Attempt {
  const a: Attempt = { id, at, result: input.result, betaId: input.betaId };
  if (input.result === 'fall') {
    if (input.fellAtNodeId) a.fellAtNodeId = input.fellAtNodeId;
    if (input.fellAtMove) a.fellAtMove = input.fellAtMove;
    // In the order of the list, whatever the order of the taps.
    const reasons = FALL_REASONS.filter((r) => input.reasons?.includes(r));
    if (reasons.length > 0) a.reasons = reasons;
    if (input.ownReasons?.length) a.ownReasons = input.ownReasons;
  }
  const note = cleanNote(input.note);
  if (note) a.note = note;
  return a;
}

/** Logs an attempt in the session of `now`'s day, starting that session if needed. */
export function addAttempt(p: Project, input: AttemptInput, now = new Date(), id: ID = newId()): Project {
  const day = dayKey(now);
  const at = now.toISOString();
  const attempt = makeAttempt({ ...input, note: input.note?.trim() }, id, at);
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

export type AttemptPatch = Partial<Pick<AttemptInput, 'result' | 'fellAtNodeId' | 'fellAtMove' | 'reasons' | 'ownReasons' | 'note'>>;

/**
 * Changes an attempt. Setting `fellAtNodeId` / `reasons` to undefined clears it. A function gets the
 * attempt as it is now: two quick taps on two reasons both count.
 */
export function updateAttempt(p: Project, id: ID, patch: AttemptPatch | ((a: Attempt) => AttemptPatch)): Project {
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
          reasons: a.reasons,
          ownReasons: a.ownReasons,
          note: a.note,
          ...(typeof patch === 'function' ? patch(a) : patch),
        };
        return makeAttempt(merged, a.id, a.at);
      }),
    };
  });
  return changed ? { ...p, sessions } : p;
}

/**
 * Moves an attempt to another day (the diary lets the climber fix the date afterwards): it keeps
 * its time of day and takes its place among that day's attempts, starting the day if needed. The
 * day it leaves goes if nothing else is on it (no attempts, no note).
 */
export function moveAttempt(p: Project, id: ID, day: string, newSessionId: ID = newId()): Project {
  if (!DAY_RE.test(day)) return p;
  const from = p.sessions.find((s) => s.attempts.some((a) => a.id === id));
  if (!from || from.day === day) return p;
  const old = from.attempts.find((a) => a.id === id)!;
  const moved: Attempt = { ...old, at: atDay(day, new Date(old.at)).toISOString() };
  const byTime = (a: Attempt, b: Attempt) => a.at.localeCompare(b.at);
  let sessions = p.sessions
    .map((s) => (s === from ? { ...s, attempts: s.attempts.filter((a) => a.id !== id) } : s))
    .filter((s) => s.id !== from.id || !isEmptyDay(s));
  const target = sessions.find((s) => s.day === day);
  if (target) {
    sessions = sessions.map((s) => (s === target ? { ...s, attempts: [...s.attempts, moved].sort(byTime) } : s));
  } else {
    sessions = [...sessions, { id: newSessionId, day, startedAt: moved.at, attempts: [moved] }].sort((a, b) =>
      a.day.localeCompare(b.day),
    );
  }
  return { ...p, sessions };
}

/**
 * Moves a whole day (note, voice notes and attempts) to another date. If that day already has a
 * page the two become one: attempts and voice notes in time order, the notes one after the other.
 */
export function moveDay(p: Project, from: string, to: string): Project {
  const source = sessionOfDay(p, from);
  if (!source || from === to || !DAY_RE.test(to)) return p;
  const at = (iso: string) => atDay(to, new Date(iso)).toISOString();
  const moved: Session = {
    ...source,
    day: to,
    startedAt: at(source.startedAt),
    attempts: source.attempts.map((a) => ({ ...a, at: at(a.at) })),
  };
  const target = sessionOfDay(p, to);
  const rest = p.sessions.filter((s) => s !== source && s !== target);
  return { ...p, sessions: [...rest, target ? mergeDays(target, moved) : moved].sort((a, b) => a.day.localeCompare(b.day)) };
}

function mergeDays(a: Session, b: Session): Session {
  const note = [a.note, b.note].filter(Boolean).join('\n\n');
  const voiceNotes = [...(a.voiceNotes ?? []), ...(b.voiceNotes ?? [])].sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  return {
    id: a.id,
    day: a.day,
    startedAt: a.startedAt < b.startedAt ? a.startedAt : b.startedAt,
    ...(note ? { note } : {}),
    ...(voiceNotes.length > 0 ? { voiceNotes } : {}),
    attempts: [...a.attempts, ...b.attempts].sort((x, y) => x.at.localeCompare(y.at)),
  };
}

/** A diary page can be long; attempt and hold notes stay short (NOTE_MAX). */
export const DAY_NOTE_MAX = 2000;

/**
 * Writes the diary note of a day: the session of that day gets it, and is started
 * (with no attempts) if there is none yet. Clearing the note of a day without
 * attempts removes that day.
 */
export function setDayNote(p: Project, day: string, note: string, now = new Date(), id: ID = newId()): Project {
  const existing = sessionOfDay(p, day);
  // Two days made one can hold a longer note: editing it must not cut it.
  const text = note.slice(0, Math.max(DAY_NOTE_MAX, existing?.note?.length ?? 0));
  const clean = text.trim() ? text : undefined;
  if (!existing) {
    if (!clean) return p;
    const session: Session = { id, day, startedAt: now.toISOString(), note: clean, attempts: [] };
    return { ...p, sessions: [...p.sessions, session].sort((a, b) => a.day.localeCompare(b.day)) };
  }
  if (existing.note === clean) return p;
  if (!clean && existing.attempts.length === 0 && !existing.voiceNotes?.length) {
    return { ...p, sessions: p.sessions.filter((s) => s !== existing) };
  }
  const { note: _old, ...rest } = existing;
  const updated: Session = clean ? { ...rest, note: clean } : rest;
  return { ...p, sessions: p.sessions.map((s) => (s === existing ? updated : s)) };
}

/** Removes an attempt; a session left with nothing on it (no attempts, note or voice notes) goes too. */
export function deleteAttempt(p: Project, id: ID): Project {
  const from = p.sessions.find((s) => s.attempts.some((a) => a.id === id));
  if (!from) return p;
  const sessions = p.sessions
    .map((s) => (s === from ? { ...s, attempts: s.attempts.filter((a) => a.id !== id) } : s))
    .filter((s) => s.id !== from.id || !isEmptyDay(s));
  return { ...p, sessions };
}

/** A day with no attempts, no note and no voice notes: nothing to keep. */
export function isEmptyDay(s: Session): boolean {
  return s.attempts.length === 0 && !s.note && !s.voiceNotes?.length;
}

/** Longest voice note: the recorder stops by itself here (a backup file stays light). */
export const VOICE_NOTE_MAX_MS = 3 * 60 * 1000;

/**
 * Adds a voice note to the page of a day, starting that day if needed. The sound itself is
 * already stored (Dexie `audio`) under `audioId`.
 */
export function addVoiceNote(
  p: Project,
  day: string,
  input: { audioId: ID; durationMs: number },
  now = new Date(),
  id: ID = newId(),
  sessionId: ID = newId(),
): Project {
  if (!DAY_RE.test(day)) return p;
  const note: VoiceNote = {
    id,
    audioId: input.audioId,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    createdAt: now.toISOString(),
  };
  const existing = sessionOfDay(p, day);
  if (existing) {
    const voiceNotes = [...(existing.voiceNotes ?? []), note];
    return { ...p, sessions: p.sessions.map((s) => (s === existing ? { ...s, voiceNotes } : s)) };
  }
  const session: Session = { id: sessionId, day, startedAt: note.createdAt, voiceNotes: [note], attempts: [] };
  return { ...p, sessions: [...p.sessions, session].sort((a, b) => a.day.localeCompare(b.day)) };
}

/** Removes a voice note; its day goes too when nothing else is on it. The caller deletes the sound. */
export function deleteVoiceNote(p: Project, id: ID): Project {
  const from = p.sessions.find((s) => s.voiceNotes?.some((v) => v.id === id));
  if (!from) return p;
  const rest = from.voiceNotes!.filter((v) => v.id !== id);
  const { voiceNotes: _old, ...base } = from;
  const updated: Session = rest.length > 0 ? { ...base, voiceNotes: rest } : base;
  const sessions = p.sessions.map((s) => (s === from ? updated : s)).filter((s) => s !== updated || !isEmptyDay(s));
  return { ...p, sessions };
}

/** Move where the climber fell: the hold's current move, else the number saved with the attempt. */
export function attemptMove(beta: Beta | undefined, a: Attempt): number | undefined {
  if (a.result !== 'fall') return undefined;
  const node = a.fellAtNodeId ? beta?.nodes.find((n) => n.id === a.fellAtNodeId) : undefined;
  return node?.move ?? a.fellAtMove;
}

/** The patch that puts a fall on a move: on the hold of that move if there is one (a hand first). 0 = unknown. */
export function fallAtMove(beta: Beta | undefined, move: number): AttemptPatch {
  const there = beta?.nodes.filter((n) => n.move === move) ?? [];
  const node = there.find((n) => n.limb === 'LH' || n.limb === 'RH') ?? there[0];
  return { fellAtNodeId: node?.id, fellAtMove: move || undefined };
}

/** Total attempts on the project, across sessions. */
export function attemptCount(p: Project): number {
  return p.sessions.reduce((n, s) => n + s.attempts.length, 0);
}

export interface LogStats {
  attempts: number;
  sessions: number;
  sends: number;
  /** Day of the first send ("YYYY-MM-DD"). */
  firstSendDay?: string;
  /** Highest move reached in a fall, on the beta each attempt was made on. */
  highPoint?: number;
  /** Move with the most falls (the higher one on a tie) and how many. */
  crux?: { move: number; falls: number };
  /** Fall reasons, most frequent first. A fall with two reasons counts for both. */
  reasons: ({ reason: FallReason; count: number } | { own: string; count: number })[];
}

/** Numbers for the history sheet. Derived on the fly, never stored. */
export function logStats(p: Project): LogStats {
  const betas = new Map(p.betas.map((b) => [b.id, b]));
  const fallsAt = new Map<number, number>();
  const reasons = new Map<FallReason, number>();
  const own = new Map<string, { own: string; count: number }>();
  const stats: LogStats = { attempts: 0, sessions: p.sessions.length, sends: 0, reasons: [] };
  for (const s of p.sessions) {
    for (const a of s.attempts) {
      stats.attempts++;
      if (a.result === 'send') {
        stats.sends++;
        if (!stats.firstSendDay || s.day < stats.firstSendDay) stats.firstSendDay = s.day;
        continue;
      }
      for (const r of a.reasons ?? []) reasons.set(r, (reasons.get(r) ?? 0) + 1);
      for (const r of a.ownReasons ?? []) {
        const known = own.get(reasonKey(r));
        if (known) known.count++;
        else own.set(reasonKey(r), { own: r, count: 1 });
      }
      const move = attemptMove(betas.get(a.betaId), a);
      if (!move) continue;
      fallsAt.set(move, (fallsAt.get(move) ?? 0) + 1);
      stats.highPoint = Math.max(stats.highPoint ?? 0, move);
    }
  }
  for (const [move, falls] of fallsAt) {
    if (!stats.crux || falls > stats.crux.falls || (falls === stats.crux.falls && move > stats.crux.move)) {
      stats.crux = { move, falls };
    }
  }
  stats.reasons = [
    ...FALL_REASONS.filter((r) => reasons.has(r)).map((reason) => ({ reason, count: reasons.get(reason)! })),
    ...own.values(),
  ].sort((a, b) => b.count - a.count);
  return stats;
}
