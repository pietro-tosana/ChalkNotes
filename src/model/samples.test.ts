// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { it as itStrings } from '../i18n/it';
import { holdsFor, NOTE_MAX } from './edit';
import { logStats } from './log';
import { parseProject } from './migrations';
import { buildSample, kosterlitz, SAMPLE_KEYS, sampleKeyOf, sampleProjects } from './samples';
import { lastMove } from './sequence';

const now = new Date(2026, 11, 14, 18, 0, 0);

describe('sample projects', () => {
  it('are valid documents: two boulders and a route on the sheet, all on the map', () => {
    const [boulder, route, kosterlitz] = sampleProjects(en.samples, now, { burden: 'photo-1', kosterlitz: 'photo-2' });
    for (const p of [boulder!, route!, kosterlitz!]) {
      expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
      expect(p.meta.location?.lat).toBeDefined();
    }
    expect(boulder!.meta).toMatchObject({ name: 'Burden of Dreams', style: 'boulder', grade: '9A' });
    // Burden of Dreams ships no photo: it stays on the sheet even if an image id is passed.
    expect(boulder!.background).toMatchObject({ mode: 'blueprint', aspectRatio: 3 / 4, blueprint: { rock: 'boulders' } });
    expect(boulder!.background.photo).toBeUndefined();
    expect(route!.meta).toMatchObject({ name: 'Cobra Crack', style: 'lead', grade: '8c', cover: { kind: 'emoji', emoji: '🐍' } });
    expect(route!.background).toMatchObject({ mode: 'blueprint', blueprint: { rock: 'granite' } });
    expect(kosterlitz!.meta).toMatchObject({ name: 'Kosterlitz', style: 'boulder', grade: '6B', area: 'Valle Orco', crag: 'Sergent' });
    // No example ships a photo for now: an image id alone does not put one on the wall.
    expect(kosterlitz!.background).toMatchObject({ mode: 'blueprint', aspectRatio: 4 / 3, blueprint: { rock: 'granite' } });
    expect(kosterlitz!.background.photo).toBeUndefined();
  });

  it('open on their photo once one is shipped and stored', () => {
    const photo = { width: 400, height: 300, adjust: { grayscale: false, contrast: 0, brightness: 0 } };
    const p = buildSample({ ...kosterlitz(en.samples), photo }, now, 'photo-3');
    expect(p.background).toMatchObject({ mode: 'photo', aspectRatio: 4 / 3, photo: { imageId: 'photo-3', ...photo } });
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    // Not stored (it could not be loaded): back on the sheet.
    expect(buildSample({ ...kosterlitz(en.samples), photo }, now).background.mode).toBe('blueprint');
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
        for (const a of s.attempts) if (a.result === 'fall') expect(beta.nodes.find((n) => n.id === a.fellAtNodeId)?.move).toBe(a.fellAtMove);
      }
      expect(logStats(p).highPoint ?? 0).toBeLessThanOrEqual(lastMove(beta));
    }
  });

  it('keep the real dates of Kosterlitz, from the first try to the send', () => {
    const k = sampleProjects(en.samples, now, {}, ['kosterlitz'])[0]!;
    expect(k.sessions.map((s) => s.day)).toEqual(['2020-10-31', '2021-09-30', '2022-05-30', '2022-09-29', '2025-05-30']);
    expect(k.sessions.at(-1)!.attempts[0]!.result).toBe('send');
    expect(logStats(k).firstSendDay).toBe('2025-05-30');
  });

  it('get new IDs each time, notes in the language given, and a key by name', () => {
    const a = sampleProjects(en.samples, now);
    const b = sampleProjects(itStrings.samples, now);
    expect(a[0]!.id).not.toBe(b[0]!.id);
    expect(a[0]!.sessions[0]!.note).toBe(en.samples.bodDay);
    expect(b[0]!.sessions[0]!.note).toBe(itStrings.samples.bodDay);
    expect(a.map((p) => sampleKeyOf(p.meta.name))).toEqual(SAMPLE_KEYS);
    expect(sampleKeyOf('Bimbaluna')).toBeUndefined();
  });
});
