// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, test } from 'vitest';
import { en } from '../../i18n/en';
import { activeBeta } from '../../model/edit';
import { sampleProjects } from '../../model/samples';
import type { Project } from '../../model/types';
import { BetaLinkError, betaUrl, canShareBeta, decodeBeta, encodeBeta, findBetaPayload, HOLD_CODES, MARKER_CODES } from './betaLink';

const [burden, cobra, kosterlitz] = sampleProjects(en.samples) as [Project, Project, Project];

async function deflated(value: unknown): Promise<string> {
  const stream = new Blob([typeof value === 'string' ? value : JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return `1${Buffer.from(await new Response(stream).arrayBuffer()).toString('base64url')}`;
}
const problem = (payload: string) => decodeBeta(payload).then(() => 'opened', (err: unknown) => (err instanceof BetaLinkError ? err.problem : err));

describe('beta link', () => {
  test.each([burden, cobra, kosterlitz])('carries the whole drawing of $meta.name', async (p) => {
    const { project, photoLeftOut } = await decodeBeta(await encodeBeta(p));
    expect(photoLeftOut).toBe(false);
    expect(project.background).toEqual(p.background);
    const { location: _l, ...meta } = p.meta;
    expect(project.meta).toEqual(meta);
    const [a, b] = [activeBeta(p), activeBeta(project)];
    expect(b.nodes.map(({ id: _i, createdAt: _c, pos: _p, ...n }) => n)).toEqual(a.nodes.map(({ id: _i, createdAt: _c, pos: _p, ...n }) => n));
    expect(b.markers.map(({ id: _i, createdAt: _c, pos: _p, ...m }) => m)).toEqual(a.markers.map(({ id: _i, createdAt: _c, pos: _p, ...m }) => m));
    [...a.nodes, ...a.markers].forEach((item, i) => {
      const got = [...b.nodes, ...b.markers][i]!;
      expect(Math.abs(got.pos.x - item.pos.x)).toBeLessThan(0.001);
      expect(Math.abs(got.pos.y - item.pos.y)).toBeLessThan(0.001);
    });
  });

  test('stays short enough for a chat message', async () => {
    expect((await encodeBeta(burden)).length).toBeLessThan(400);
    expect((await encodeBeta(cobra)).length).toBeLessThan(1000);
  });

  test('leaves the diary, IDs, the phone position and photos out', async () => {
    const p: Project = {
      ...kosterlitz,
      meta: { ...kosterlitz.meta, cover: { kind: 'photo', imageId: 'cover', width: 10, height: 10 }, location: { refs: [], lat: 45.1, lon: 7.1, coordsFrom: 'device' } },
      background: {
        ...kosterlitz.background,
        mode: 'photo',
        photo: { imageId: 'wall', width: 400, height: 300, adjust: { grayscale: true, contrast: 30, brightness: 0 } },
      },
    };
    const { project, photoLeftOut } = await decodeBeta(await encodeBeta(p));
    expect(photoLeftOut).toBe(true);
    expect(project.sessions).toEqual([]);
    expect(project.id).not.toBe(p.id);
    expect(project.meta.cover).toBeUndefined();
    expect(project.meta.location).toBeUndefined();
    expect(project.background.mode).toBe('blueprint');
    expect(project.background.photo).toBeUndefined();
  });

  test('keeps a catalog place with its ids, not a pin dropped next to it', async () => {
    const refs = [
      { source: 'osm' as const, id: 'node/1', kind: 'crag' as const, name: 'Sergent' },
      { source: 'openbeta' as const, id: 'abc', kind: 'area' as const, name: 'Orco Valley' },
    ];
    const at = (coordsFrom: 'catalog' | 'map') => ({ ...kosterlitz, meta: { ...kosterlitz.meta, location: { refs, lat: 45.457, lon: 7.3, coordsFrom } } });
    expect((await decodeBeta(await encodeBeta(at('catalog')))).project.meta.location).toEqual({ refs, lat: 45.457, lon: 7.3, coordsFrom: 'catalog' });
    expect((await decodeBeta(await encodeBeta(at('map')))).project.meta.location).toEqual({ refs });
  });

  test('hidden layers stay home, like in the shared image', async () => {
    const hide = (p: Project, kinds: string[]): Project => ({
      ...p,
      betas: p.betas.map((b) => ({ ...b, layers: b.layers.map((l) => (kinds.includes(l.kind) ? { ...l, visible: false } : l)) })),
    });
    const beta = activeBeta((await decodeBeta(await encodeBeta(hide(cobra, ['crux'])))).project);
    expect(beta.nodes).toHaveLength(activeBeta(cobra).nodes.length);
    expect(beta.markers.every((m) => m.layer === 'tactics')).toBe(true);
    expect(canShareBeta(cobra)).toBe(true);
    expect(canShareBeta(hide(cobra, ['movement', 'tactics', 'crux']))).toBe(false);
  });

  test('every note is carried word for word, and a very long name still opens', async () => {
    const note = 'Pollice sul cristallo 💎\n“poi” il tallone: è tutto lì';
    const beta = activeBeta(cobra);
    const p: Project = {
      ...cobra,
      meta: { ...cobra.meta, name: 'x'.repeat(500) },
      betas: [{ ...beta, nodes: beta.nodes.map((n, i) => ({ ...n, note: `${note} ${i}` })), markers: beta.markers.map((m, i) => ({ ...m, note: `${note} m${i}` })) }],
    };
    const { project } = await decodeBeta(await encodeBeta(p));
    expect(project.meta.name).toHaveLength(200);
    expect(activeBeta(project).nodes.map((n) => n.note)).toEqual(beta.nodes.map((_, i) => `${note} ${i}`));
    expect(activeBeta(project).markers.map((m) => m.note)).toEqual(beta.markers.map((_, i) => `${note} m${i}`));
  });

  test('has a code for every hold and marker, in an order that never changes', () => {
    expect([...HOLD_CODES].sort()).toEqual(Object.keys(en.hold).sort());
    expect([...MARKER_CODES].sort()).toEqual(Object.keys(en.marker).sort());
    expect(HOLD_CODES.indexOf('knee-bar')).toBe(20);
    expect(MARKER_CODES.indexOf('note')).toBe(6);
  });

  test('a link made by the first version still opens', async () => {
    const v1 = await deflated({ n: 'Old', g: '7a', s: 1, b: [0.75, 0.05, 0, 1, 1], h: [[0, 500, 1000, 1], [9, 400, 1000, 2, 3, 'left thumb']], q: [[0, 200, 700, 2]] });
    const { project } = await decodeBeta(v1);
    expect(project.background.blueprint.rock).toBe('granite');
    expect(activeBeta(project).nodes[1]).toMatchObject({ limb: 'RH', hold: 'crimp', move: 2, match: 3, note: 'left thumb', pos: { x: 0.4, y: 0.75 } });
    expect(activeBeta(project).markers[0]).toMatchObject({ layer: 'tactics', kind: 'clip', afterMove: 2 });
  });

  test('damaged, hostile or newer links are refused', async () => {
    const good = await encodeBeta(cobra);
    expect(await problem(good.slice(0, -40))).toBe('invalid');
    expect(await problem('1')).toBe('invalid');
    expect(await problem('hello')).toBe('invalid');
    expect(await problem(`2${good.slice(1)}`)).toBe('newer');
    const sheet = [0.75, 0.05, 0, 1, 0];
    expect(await problem(await deflated({ n: 'Bomb', b: sheet, h: [], x: 'a'.repeat(5_000_000) }))).toBe('invalid');
    expect(await problem(await deflated({ n: 'Huge', b: [1e-9, 0.05, 0, 1, 0], h: [] }))).toBe('invalid');
    expect(await problem(await deflated({ n: 'Moves', b: sheet, h: [[0, 1, 1, 1e9]] }))).toBe('invalid');
    expect(await problem(await deflated({ n: 'New hold', b: sheet, h: [[4 * 60, 1, 1, 1]] }))).toBe('newer');
  });

  test('the payload is found in a pasted message', async () => {
    const payload = await encodeBeta(burden);
    const url = betaUrl(payload, { origin: 'https://example.org', pathname: '/ChalkNotes/' });
    expect(url).toBe(`https://example.org/ChalkNotes/#/b/${payload}`);
    expect(findBetaPayload(`Burden of Dreams 9A ${url}\nciao`)).toBe(payload);
    expect(findBetaPayload('https://example.org/')).toBeNull();
  });
});
