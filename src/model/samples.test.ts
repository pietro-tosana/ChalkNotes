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
  it('are valid documents: a boulder and a route, on granite, placed on the map', () => {
    const [boulder, route] = sampleProjects(en.samples, now);
    for (const p of [boulder!, route!]) {
      expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
      expect(p.background.blueprint.rock).toBe('granite');
      expect(p.meta.location?.lat).toBeDefined();
    }
    expect(boulder!.meta).toMatchObject({ name: 'Burden of Dreams', style: 'boulder', grade: '9A' });
    expect(route!.meta).toMatchObject({ name: 'Cobra Crack', style: 'lead', grade: '8c' });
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
    expect(a[0]!.betas[0]!.nodes[0]!.note).toBe(en.samples.bodStart);
    expect(b[0]!.betas[0]!.nodes[0]!.note).toBe(itStrings.samples.bodStart);
  });
});
