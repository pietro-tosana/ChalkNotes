// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { cloneWithNewIds } from './copy';
import { newProject } from './defaults';
import { activeBeta, addNode, deleteNode } from './edit';
import { addAttempt, addOwnReason, fallAtMove, moveDay, OWN_REASON_MAX, ownReasonsOf, toggleOwnReason, toggleReason, addVoiceNote, atDay, deleteVoiceNote, attemptCount, logStats, attemptMove, dayKey, deleteAttempt, moveAttempt, sessionOfDay, setDayNote, updateAttempt } from './log';
import { migrate, parseProject } from './migrations';
import type { Project } from './types';

const morning = new Date(2026, 11, 11, 9, 30);
const evening = new Date(2026, 11, 11, 22, 45);
const nextDay = new Date(2026, 11, 12, 10, 0);

function wall(): Project {
  let p = newProject({ name: 'A', style: 'lead' });
  p = addNode(p, 'LH', { x: 0.2, y: 0.8 }, 'a');
  p = addNode(p, 'RH', { x: 0.5, y: 0.5 }, 'b');
  p = addNode(p, 'LH', { x: 0.4, y: 0.2 }, 'c');
  return p;
}
const fall = (p: Project, nodeId: string, move: number) => ({
  result: 'fall' as const,
  betaId: p.activeBetaId,
  fellAtNodeId: nodeId,
  fellAtMove: move,
});

describe('attempt log', () => {
  it('uses the local calendar day', () => {
    expect(dayKey(evening)).toBe('2026-12-11');
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('groups attempts of the same day in one session', () => {
    let p = wall();
    p = addAttempt(p, { ...fall(p, 'b', 2), reasons: ['foot-slip'], note: '  piede alto  ' }, morning, 't1');
    p = addAttempt(p, { result: 'send', betaId: p.activeBetaId }, evening, 't2');
    p = addAttempt(p, fall(p, 'c', 3), nextDay, 't3');
    expect(p.sessions.map((s) => [s.day, s.attempts.map((a) => a.id)])).toEqual([
      ['2026-12-11', ['t1', 't2']],
      ['2026-12-12', ['t3']],
    ]);
    expect(sessionOfDay(p, '2026-12-11')!.attempts[0]).toMatchObject({ reasons: ['foot-slip'], note: 'piede alto' });
    expect(attemptCount(p)).toBe(3);
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('keeps fall details only on falls', () => {
    let p = wall();
    p = addAttempt(p, { ...fall(p, 'b', 2), result: 'send', reasons: ['pump'] }, morning, 't1');
    expect(p.sessions[0]!.attempts[0]).toEqual({ id: 't1', at: morning.toISOString(), result: 'send', betaId: p.activeBetaId });
  });

  it('follows the hold when moves are renumbered, falls back to the saved number', () => {
    let p = addAttempt(wall(), fall(wall(), 'c', 3), morning, 't1');
    p = deleteNode(p, 'a'); // auto numbering: c becomes move 2
    const attempt = p.sessions[0]!.attempts[0]!;
    expect(attemptMove(activeBeta(p), attempt)).toBe(2);
    p = deleteNode(p, 'c');
    expect(attemptMove(activeBeta(p), attempt)).toBe(3);
  });

  it('updates and deletes attempts, dropping empty sessions', () => {
    let p = wall();
    p = addAttempt(p, fall(p, 'b', 2), morning, 't1');
    p = addAttempt(p, fall(p, 'b', 2), nextDay, 't2');
    p = updateAttempt(p, 't1', { reasons: ['pump'], note: 'ghisa' });
    expect(p.sessions[0]!.attempts[0]).toMatchObject({ reasons: ['pump'], note: 'ghisa' });
    p = updateAttempt(p, 't1', { note: 'ghisa ' });
    expect(p.sessions[0]!.attempts[0]!.note).toBe('ghisa ');
    p = updateAttempt(p, 't1', { reasons: undefined, note: '  ' });
    expect(p.sessions[0]!.attempts[0]!.reasons).toBeUndefined();
    expect('note' in p.sessions[0]!.attempts[0]!).toBe(false);
    expect(updateAttempt(p, 'nope', { reasons: ['pump'] })).toBe(p);
    p = deleteAttempt(p, 't1');
    expect(p.sessions.map((s) => s.day)).toEqual(['2026-12-12']);
    expect(deleteAttempt(p, 'nope')).toBe(p);
  });

  it('copies attempts with the copied beta and holds', () => {
    let p = wall();
    p = addAttempt(p, fall(p, 'b', 2), morning);
    const copy = cloneWithNewIds(p);
    const a = copy.sessions[0]!.attempts[0]!;
    expect(a.betaId).toBe(copy.activeBetaId);
    expect(attemptMove(activeBeta(copy), a)).toBe(2);
    expect(activeBeta(copy).nodes.some((n) => n.id === a.fellAtNodeId)).toBe(true);
    expect(a.id).not.toBe(p.sessions[0]!.attempts[0]!.id);
  });
});

describe('fall reasons', () => {
  it('keeps several reasons on one fall, in the order of the list', () => {
    let p = wall();
    p = addAttempt(p, { ...fall(p, 'b', 2), reasons: ['head', 'foot-slip'], ownReasons: ['cold hands'] }, morning, 't1');
    expect(p.sessions[0]!.attempts[0]).toMatchObject({ reasons: ['foot-slip', 'head'], ownReasons: ['cold hands'] });
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    // Two quick taps: each one starts from the attempt as it is by then.
    p = updateAttempt(p, 't1', (a) => toggleReason(a, 'pump'));
    p = updateAttempt(p, 't1', (a) => toggleReason(a, 'head'));
    p = updateAttempt(p, 't1', (a) => toggleOwnReason(a, 'Cold hands'));
    expect(p.sessions[0]!.attempts[0]!.reasons).toEqual(['foot-slip', 'pump']);
    expect('ownReasons' in p.sessions[0]!.attempts[0]!).toBe(false);
    p = updateAttempt(p, 't1', { note: 'x' });
    expect(p.sessions[0]!.attempts[0]!.reasons).toEqual(['foot-slip', 'pump']);
  });

  it('puts the words of the climber in place of "other"', () => {
    expect(addOwnReason({ reasons: ['pump', 'other'] }, '  cold   hands ')).toEqual({ reasons: ['pump'], ownReasons: ['cold hands'] });
    expect(addOwnReason({ ownReasons: ['cold hands'] }, 'Cold Hands').ownReasons).toEqual(['cold hands']);
    const same = { reasons: ['other' as const] };
    expect(addOwnReason(same, '   ')).toBe(same);
    expect(addOwnReason({}, 'x'.repeat(99)).ownReasons![0]).toHaveLength(OWN_REASON_MAX);
  });

  it('lists the own reasons of every project, most used first', () => {
    const a = addAttempt(wall(), { ...fall(wall(), 'b', 2), ownReasons: ['wet rock'] }, morning);
    let b = addAttempt(wall(), { ...fall(wall(), 'b', 2), ownReasons: ['cold hands'] }, morning);
    b = addAttempt(b, { ...fall(b, 'b', 2), ownReasons: ['Cold hands'] }, nextDay);
    expect(ownReasonsOf([a, b])).toEqual(['cold hands', 'wet rock']);
    expect(logStats(b).reasons).toEqual([{ own: 'cold hands', count: 2 }]);
    expect(ownReasonsOf([])).toEqual([]);
  });
});

describe('changing a day', () => {
  it('moves the whole day, attempts keeping their time', () => {
    let p = addAttempt(wall(), fall(wall(), 'b', 2), evening, 't1');
    p = setDayNote(p, '2026-12-11', 'cold');
    const moved = moveDay(p, '2026-12-11', '2026-12-08');
    expect(moved.sessions).toHaveLength(1);
    expect(moved.sessions[0]).toMatchObject({ id: p.sessions[0]!.id, day: '2026-12-08', note: 'cold' });
    expect(new Date(moved.sessions[0]!.attempts[0]!.at)).toEqual(new Date(2026, 11, 8, 22, 45));
    expect(moveDay(p, '2026-12-11', '2026-12-11')).toBe(p);
    expect(moveDay(p, '2026-01-01', '2026-12-08')).toBe(p);
    expect(moveDay(p, '2026-12-11', 'soon')).toBe(p);
  });

  it('joins two days without losing anything', () => {
    let p = addAttempt(wall(), fall(wall(), 'b', 2), evening, 'late');
    p = setDayNote(p, '2026-12-11', 'x'.repeat(1500));
    p = addVoiceNote(p, '2026-12-11', { audioId: 'one', durationMs: 1 }, evening);
    p = addAttempt(p, fall(p, 'c', 3), nextDay, 'early');
    p = setDayNote(p, '2026-12-12', 'y'.repeat(1500));
    p = addVoiceNote(p, '2026-12-12', { audioId: 'two', durationMs: 1 }, nextDay);
    p = moveDay(p, '2026-12-11', '2026-12-12');
    expect(p.sessions).toHaveLength(1);
    const day = p.sessions[0]!;
    expect(day.attempts.map((a) => a.id)).toEqual(['early', 'late']);
    expect(day.voiceNotes!.map((v) => v.audioId)).toEqual(['one', 'two']);
    expect(day.note).toBe(`${'y'.repeat(1500)}\n\n${'x'.repeat(1500)}`);
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    // Editing the long note keeps all of it.
    expect(setDayNote(p, '2026-12-12', day.note!.slice(1)).sessions[0]!.note).toHaveLength(3001);
  });

  it('puts a fall on another move, on its hold when there is one', () => {
    let p = addAttempt(wall(), fall(wall(), 'b', 2), morning, 't1');
    p = updateAttempt(p, 't1', fallAtMove(activeBeta(p), 3));
    expect(p.sessions[0]!.attempts[0]).toMatchObject({ fellAtNodeId: 'c', fellAtMove: 3 });
    p = updateAttempt(p, 't1', fallAtMove(activeBeta(p), 0));
    expect(attemptMove(activeBeta(p), p.sessions[0]!.attempts[0]!)).toBeUndefined();
    expect(fallAtMove(undefined, 4)).toEqual({ fellAtNodeId: undefined, fellAtMove: 4 });
  });
});

describe('migration v16 → v17', () => {
  it('turns the one reason of an old attempt into a list', () => {
    let p = wall();
    p = addAttempt(p, { ...fall(p, 'b', 2), reasons: ['other'], note: 'wind' }, morning, 't1');
    p = addAttempt(p, fall(p, 'c', 3), morning, 't2');
    const old = JSON.parse(JSON.stringify(p));
    old.schemaVersion = 16;
    old.sessions[0].attempts[0].reason = 'other';
    delete old.sessions[0].attempts[0].reasons;
    expect(parseProject(old)).toEqual(p);
  });
});

describe('log stats', () => {
  it('counts attempts, high point, crux move and reasons', () => {
    let p = wall();
    expect(logStats(p)).toEqual({ attempts: 0, sessions: 0, sends: 0, reasons: [] });
    p = addAttempt(p, { ...fall(p, 'b', 2), reasons: ['pump'] }, morning);
    p = addAttempt(p, { ...fall(p, 'b', 2), reasons: ['foot-slip'] }, morning);
    p = addAttempt(p, { ...fall(p, 'c', 3), reasons: ['pump'] }, nextDay);
    p = addAttempt(p, { result: 'fall', betaId: p.activeBetaId }, nextDay);
    p = addAttempt(p, { result: 'send', betaId: p.activeBetaId }, nextDay);
    expect(logStats(p)).toEqual({
      attempts: 5,
      sessions: 2,
      sends: 1,
      firstSendDay: '2026-12-12',
      highPoint: 3,
      crux: { move: 2, falls: 2 },
      reasons: [
        { reason: 'pump', count: 2 },
        { reason: 'foot-slip', count: 1 },
      ],
    });
  });
});

describe('migration v2 → v3', () => {
  it('adds an empty attempt log', () => {
    const v3 = wall();
    const { sessions: _s, ...rest } = JSON.parse(JSON.stringify(v3)) as Project;
    const v2 = { ...rest, schemaVersion: 2 };
    expect(migrate(v2, undefined, 3)).toMatchObject({ schemaVersion: 3, sessions: [] });
    expect(parseProject(v2)).toEqual(v3);
  });
});

describe('day notes', () => {
  it('starts the day with a note, keeps it with the attempts, removes an empty day', () => {
    let p = wall();
    p = setDayNote(p, '2026-12-11', 'condizioni perfette', morning, 's1');
    expect(p.sessions).toEqual([
      { id: 's1', day: '2026-12-11', startedAt: morning.toISOString(), note: 'condizioni perfette', attempts: [] },
    ]);
    p = addAttempt(p, fall(p, 'b', 2), evening, 't1');
    expect(p.sessions).toHaveLength(1);
    expect(sessionOfDay(p, '2026-12-11')?.attempts).toHaveLength(1);

    // The day stays while it has a note, even without attempts.
    p = deleteAttempt(p, 't1');
    expect(p.sessions).toHaveLength(1);
    p = setDayNote(p, '2026-12-11', '   ');
    expect(p.sessions).toEqual([]);
    expect(setDayNote(p, '2026-12-11', '')).toBe(p);
  });

  it('clears the note of a day that has attempts without removing the day', () => {
    let p = addAttempt(wall(), fall(wall(), 'b', 2), morning, 't1');
    p = setDayNote(p, '2026-12-11', 'ok');
    p = setDayNote(p, '2026-12-11', '');
    expect(p.sessions[0]).not.toHaveProperty('note');
    expect(p.sessions[0]!.attempts).toHaveLength(1);
  });
});

describe('voice notes', () => {
  it('start the day, keep it while any is left, and go with the day when nothing else is on it', () => {
    let p = wall();
    p = addVoiceNote(p, '2026-12-11', { audioId: 'a1', durationMs: 4200.4 }, morning, 'v1', 's1');
    expect(p.sessions).toEqual([
      {
        id: 's1',
        day: '2026-12-11',
        startedAt: morning.toISOString(),
        voiceNotes: [{ id: 'v1', audioId: 'a1', durationMs: 4200, createdAt: morning.toISOString() }],
        attempts: [],
      },
    ]);
    p = addVoiceNote(p, '2026-12-11', { audioId: 'a2', durationMs: 1000 }, evening, 'v2');
    expect(p.sessions[0]!.voiceNotes!.map((v) => v.id)).toEqual(['v1', 'v2']);

    // A day with a voice note survives clearing its text note and deleting its attempts.
    p = addAttempt(p, fall(p, 'b', 2), evening, 't1');
    p = setDayNote(p, '2026-12-11', 'ok');
    p = setDayNote(p, '2026-12-11', '');
    p = deleteAttempt(p, 't1');
    expect(p.sessions).toHaveLength(1);

    p = deleteVoiceNote(p, 'v1');
    expect(p.sessions[0]!.voiceNotes!.map((v) => v.id)).toEqual(['v2']);
    expect(deleteVoiceNote(p, 'nope')).toBe(p);
    p = deleteVoiceNote(p, 'v2');
    expect(p.sessions).toEqual([]);
  });

  it('keeps the day when its last voice note goes but a note is left', () => {
    let p = setDayNote(wall(), '2026-12-11', 'caldo', morning, 's1');
    p = addVoiceNote(p, '2026-12-11', { audioId: 'a1', durationMs: 10 }, morning, 'v1');
    p = deleteVoiceNote(p, 'v1');
    expect(p.sessions).toEqual([{ id: 's1', day: '2026-12-11', startedAt: morning.toISOString(), note: 'caldo', attempts: [] }]);
  });
});

describe('attempt dates', () => {
  it('puts a moment on another day at the same time of day', () => {
    const at = atDay('2026-12-01', evening);
    expect(dayKey(at)).toBe('2026-12-01');
    expect([at.getHours(), at.getMinutes()]).toEqual([22, 45]);
    expect(atDay(null, evening)).toBe(evening);
    expect(atDay('not a day', evening)).toBe(evening);
  });

  it('logs an attempt on a past day', () => {
    let p = addAttempt(wall(), fall(wall(), 'b', 2), nextDay, 't1');
    p = addAttempt(p, fall(p, 'c', 3), atDay('2026-12-11', nextDay), 't2');
    expect(p.sessions.map((s) => s.day)).toEqual(['2026-12-11', '2026-12-12']);
    expect(sessionOfDay(p, '2026-12-11')!.attempts.map((a) => a.id)).toEqual(['t2']);
  });

  it('moves an attempt to another day, in time order, and drops the day it leaves when empty', () => {
    let p = addAttempt(wall(), fall(wall(), 'b', 2), morning, 't1');
    p = addAttempt(p, fall(p, 'c', 3), evening, 't2');
    p = addAttempt(p, { result: 'send', betaId: p.activeBetaId }, nextDay, 't3');

    // t3 (10:00) lands between t1 (9:30) and t2 (22:45) on the 11th; the 12th is gone.
    p = moveAttempt(p, 't3', '2026-12-11');
    expect(p.sessions.map((s) => s.day)).toEqual(['2026-12-11']);
    expect(p.sessions[0]!.attempts.map((a) => a.id)).toEqual(['t1', 't3', 't2']);
    expect(dayKey(new Date(p.sessions[0]!.attempts[1]!.at))).toBe('2026-12-11');

    // To a day with no session: the day starts; a day with a note stays when emptied.
    p = setDayNote(p, '2026-12-11', 'umido');
    p = moveAttempt(p, 't1', '2026-12-05', 's5');
    p = moveAttempt(p, 't2', '2026-12-05');
    p = moveAttempt(p, 't3', '2026-12-05');
    expect(p.sessions.map((s) => [s.day, s.attempts.length])).toEqual([
      ['2026-12-05', 3],
      ['2026-12-11', 0],
    ]);
    expect(p.sessions[0]!.id).toBe('s5');
    expect(parseProject(p)).toEqual(p);

    // Same day, unknown attempt or malformed day: nothing changes.
    expect(moveAttempt(p, 't1', '2026-12-05')).toBe(p);
    expect(moveAttempt(p, 'nope', '2026-12-01')).toBe(p);
    expect(moveAttempt(p, 't1', '5/12/2026')).toBe(p);
  });
});
