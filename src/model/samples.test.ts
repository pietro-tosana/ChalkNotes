import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { it as itStrings } from '../i18n/it';
import { holdsFor, NOTE_MAX } from './edit';
import { logStats } from './log';
import { parseProject } from './migrations';
import { sampleProjects } from './samples';
import { lastMove } from './sequence';

const now = new Date(2026, 11, 14, 18, 0, 0);

describe('sample projects', () => {
  it('are valid documents: a boulder on its photo and a route on the map', () => {
    const [boulder, route] = sampleProjects(en.samples, now, 'photo-1');
    for (const p of [boulder!, route!]) expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(boulder!.meta).toMatchObject({ name: 'Burden of Dreams', style: 'boulder', grade: '9A' });
    expect(boulder!.background).toMatchObject({ mode: 'photo', photo: { imageId: 'photo-1', width: 399, height: 501 } });
    expect(route!.meta).toMatchObject({ name: 'Cobra Crack', style: 'lead', grade: '8c', cover: { kind: 'emoji', emoji: '🐍' } });
    for (const p of [boulder!, route!]) expect(p.meta.location?.lat).toBeDefined();
    expect(route!.background).toMatchObject({ mode: 'blueprint', blueprint: { rock: 'granite' } });
    // Without its photo, the boulder is drawn on the sheet.
    expect(sampleProjects(en.samples, now)[0]!.background.mode).toBe('blueprint');
  });

  it('use only holds the limb can pick, with short notes', () => {
    for (const p of sampleProjects(en.samples, now)) {
      for (const n of p.betas[0]!.nodes) {
        expect(holdsFor(n.limb)).toContain(n.hold);
        expect((n.note ?? '').length).toBeLessThanOrEqual(NOTE_MAX);
      }
      for (const m of p.betas[0]!.markers) expect((m.note ?? '').length).toBeLessThanOrEqual(NOTE_MAX);
    }
    // The route shows off every jam.
    const holds = new Set(sampleProjects(en.samples, now)[1]!.betas[0]!.nodes.map((n) => n.hold));
    for (const jam of ['finger-jam', 'crack', 'fist-jam', 'foot-jam', 'knee-bar'] as const) expect(holds).toContain(jam);
  });

  it('have diary days in the past, with falls on real holds', () => {
    for (const p of sampleProjects(en.samples, now)) {
      const beta = p.betas[0]!;
      expect(p.sessions.length).toBeGreaterThan(0);
      for (const s of p.sessions) {
        expect(s.day < '2026-12-14').toBe(true);
        for (const a of s.attempts) expect(beta.nodes.find((n) => n.id === a.fellAtNodeId)?.move).toBe(a.fellAtMove);
      }
      const stats = logStats(p);
      expect(stats.highPoint).toBeLessThanOrEqual(lastMove(beta));
    }
  });

  it('get new IDs each time and notes in the language given', () => {
    const a = sampleProjects(en.samples, now);
    const b = sampleProjects(itStrings.samples, now);
    expect(a[0]!.id).not.toBe(b[0]!.id);
    expect(a[0]!.sessions[0]!.note).toBe(en.samples.bodDay);
    expect(b[0]!.sessions[0]!.note).toBe(itStrings.samples.bodDay);
  });
});
