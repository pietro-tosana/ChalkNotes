// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it } from 'vitest';
import { newDeviceKey, signedHeaders, type DeviceKey } from '../../src/community/keys';
import { cleanCode, cleanUsername, formatCode, newRecoveryCode, PUBLISH_PER_DAY, sha256, validUsername } from '../../src/community/protocol';
import { encodeBeta } from '../../src/features/io/betaLink';
import { addMarker, addNode, updateMarker, updateNode } from '../../src/model/edit';
import { newProject } from '../../src/model/defaults';
import type { Project, ProjectMeta } from '../../src/model/types';
import { cleanUp, handle, REPORT_KEEP_MS, type Env } from './api';
import type { Database } from './db';
import { openSqlite } from './sqlite';

const DAY = 24 * 3600_000;
let db: Database;
let clock: number;
let env: Env;

beforeEach(() => {
  db = openSqlite(':memory:', new URL('../migrations', import.meta.url).pathname);
  clock = Date.UTC(2027, 0, 10, 12);
  env = { db, now: () => clock };
});

type Answer = { status: number; body: any };
async function call(method: string, path: string, body?: unknown, key?: DeviceKey, at = clock): Promise<Answer> {
  const text = body === undefined ? '' : JSON.stringify(body);
  const headers = key ? await signedHeaders(key, method, path, text, at) : {};
  const res = await handle(new Request(`https://api.test${path}`, { method, headers, ...(text ? { body: text } : {}) }), env);
  return { status: res.status, body: await res.json() };
}

async function climber(username: string) {
  const key = await newDeviceKey();
  const code = newRecoveryCode();
  const res = await call('POST', '/v1/profiles', { username, publicKey: key.publicKey, recovery: await sha256(code) }, key);
  return { key, code, res };
}

const CRAG: ProjectMeta = {
  name: 'Kosterlitz',
  style: 'boulder',
  grade: '6B',
  area: 'Valle Orco',
  crag: 'Sergent',
  location: { refs: [{ source: 'osm', id: 'node/1', kind: 'crag', name: 'Sergent' }], lat: 45.457, lon: 7.3, coordsFrom: 'catalog' },
};

function drawn(meta: ProjectMeta = CRAG): Project {
  let p = addNode(addNode(newProject(meta), 'LH', { x: 0.4, y: 0.6 }, 'a'), 'RH', { x: 0.6, y: 0.4 }, 'b');
  p = updateNode(p, 'a', { note: 'thumb on top' });
  p = addMarker(p, 'note', { x: 0.5, y: 0.5 }, 'n');
  return updateMarker(p, 'n', { note: 'keep the hips in' });
}
const published = async (p = drawn(), pin?: { lat: number; lon: number }) => ({ payload: await encodeBeta(p), ...(pin ? { pin } : {}) });
const put = async (key: DeviceKey, id = crypto.randomUUID() as string, p?: Project) => ({ id, res: await call('PUT', `/v1/betas/${id}`, await published(p), key) });
const reportBody = (n: number) => ({ reason: 'wrong', reporter: `device-token-${n}-0123456789` });
const makeModerator = (name: string) => db.prepare('UPDATE profiles SET moderator = 1 WHERE username = ?').bind(name).run();

describe('names and codes', () => {
  it('cleans and checks usernames', () => {
    expect(cleanUsername(' Marta Climbs ')).toBe('marta_climbs');
    expect(['ma', 'a'.repeat(21), '_marta', 'marta__c', 'màrta', 'admin', 'chalk_notes'].map(validUsername)).toEqual(Array(7).fill(false));
    expect(validUsername('marta_8a')).toBe(true);
  });

  it('makes codes that survive being copied by hand', () => {
    const code = newRecoveryCode();
    expect(formatCode(code)).toMatch(/^[2-9A-Z]{4}(-[2-9A-Z]{4}){3}$/);
    expect(cleanCode(` ${formatCode(code).toLowerCase()} `)).toBe(code);
  });
});

describe('profiles', () => {
  it('takes a free name once, whatever the capitals', async () => {
    expect((await climber('Marta')).res).toEqual({ status: 200, body: { username: 'marta' } });
    expect((await climber('MARTA')).res).toEqual({ status: 409, body: { error: 'name-taken' } });
    expect((await climber('x')).res.body.error).toBe('name-invalid');
  });

  it('stores no code, only its hash', async () => {
    const { code } = await climber('marta');
    const row = await db.prepare('SELECT * FROM profiles').first();
    expect(JSON.stringify(row)).not.toContain(code);
  });

  it('comes back on a new phone with name and code, and only with those', async () => {
    const { key, code } = await climber('marta');
    await put(key);
    const phone = await newDeviceKey();
    const back = (c: string, username = 'marta') => call('POST', '/v1/keys', { username, code: c, publicKey: phone.publicKey }, phone);
    expect((await back(newRecoveryCode())).body.error).toBe('wrong-code');
    expect((await back(code, 'nobody')).body.error).toBe('wrong-code');
    expect((await call('GET', '/v1/me', undefined, phone)).body.error).toBe('no-profile');
    expect((await back(formatCode(code))).body).toEqual({ username: 'marta' });
    expect((await call('GET', '/v1/me', undefined, phone)).body.betas).toHaveLength(1);
    expect((await call('GET', '/v1/me', undefined, key)).status).toBe(200);
  });

  it('exports and deletes everything', async () => {
    const marta = await climber('marta');
    const luca = await climber('luca');
    const { id } = await put(marta.key);
    const other = await put(luca.key);
    await call('PUT', `/v1/betas/${id}/thanks`, undefined, luca.key);
    await call('PUT', `/v1/betas/${other.id}/thanks`, undefined, marta.key);
    await call('POST', `/v1/betas/${id}/reports`, reportBody(1));
    const data = (await call('GET', '/v1/me/export', undefined, marta.key)).body;
    expect(data).toMatchObject({ profile: { username: 'marta' }, betas: [{ id }], thanksGiven: [{ beta_id: other.id }] });

    expect((await call('DELETE', '/v1/me', undefined, marta.key)).status).toBe(200);
    for (const table of ['keys', 'betas', 'thanks', 'reports']) {
      const { results } = await db.prepare(`SELECT * FROM ${table}`).all<{ profile_id?: string }>();
      expect(results).toHaveLength(table === 'keys' || table === 'betas' ? 1 : 0);
    }
    expect((await call('GET', '/v1/me', undefined, marta.key)).body.error).toBe('no-profile');
    expect((await call('GET', `/v1/betas/${other.id}`)).body.beta.thanks).toBe(0);
  });
});

describe('names', () => {
  it('says if a name is free and which authors still exist', async () => {
    const { key } = await climber('marta');
    const boss = await climber('pietro');
    await makeModerator('pietro');
    const free = async (n: string) => (await call('GET', `/v1/names/${n}`)).body.free;
    expect([await free('Marta'), await free('luca'), await free('x')]).toEqual([false, true, false]);
    expect((await call('GET', '/v1/authors?names=marta,luca')).body).toEqual({ authors: { marta: clock } });
    await call('DELETE', '/v1/me', undefined, key);
    await call('DELETE', '/v1/me', undefined, boss.key);
    expect((await call('GET', '/v1/authors?names=marta')).body).toEqual({ authors: {} });
    // The name of a moderator is not given away.
    expect([await free('marta'), await free('pietro')]).toEqual([true, false]);
  });
});

describe('signatures', () => {
  it('refuses a changed body, another path, an old request and a stranger', async () => {
    const { key } = await climber('marta');
    const id = crypto.randomUUID();
    const path = `/v1/betas/${id}`;
    const good = JSON.stringify(await published());
    const send = async (headers: Record<string, string>, body: string, to = path) =>
      (await (await handle(new Request(`https://api.test${to}`, { method: 'PUT', headers, body }), env)).json()) as { error?: string };
    const headers = await signedHeaders(key, 'PUT', path, good, clock);
    expect((await send(headers, `${good} `)).error).toBe('bad-signature');
    expect((await send(headers, good, `/v1/betas/${crypto.randomUUID()}`)).error).toBe('bad-signature');
    expect((await send(await signedHeaders(key, 'PUT', path, good, clock - 10 * 60_000), good)).error).toBe('clock');
    const stranger = await newDeviceKey();
    expect((await send({ ...(await signedHeaders(stranger, 'PUT', path, good, clock)), 'x-chalk-key': key.id }, good)).error).toBe('bad-signature');
    expect((await send({}, good)).error).toBe('no-profile');
    expect((await send(headers, good)).error).toBeUndefined();
  });
});

describe('betas', () => {
  it('shows a published beta to anyone, with its notes, on its crag', async () => {
    const { key } = await climber('marta');
    const { id, res } = await put(key);
    expect(res.body.beta).toMatchObject({ id, author: 'marta', name: 'Kosterlitz', grade: '6B', moves: 2, notes: true, state: 'public' });
    expect((await call('GET', '/v1/places')).body.places).toEqual([{ key: 'osm:node/1', name: 'Sergent', area: 'Valle Orco', lat: 45.457, lon: 7.3, count: 1 }]);
    expect((await call('GET', '/v1/betas?place=osm:node/1')).body.betas).toHaveLength(1);
    expect((await call('GET', '/v1/betas')).body.betas[0]).toMatchObject({ id, thanks: 0 });
    expect((await call('GET', `/v1/betas/${id}`)).body.beta).toMatchObject({ mine: false, thanked: false });
    expect((await call('GET', `/v1/betas/${id}`, undefined, key)).body.beta.mine).toBe(true);
  });

  it('updates and removes only for its author', async () => {
    const marta = await climber('marta');
    const luca = await climber('luca');
    const { id } = await put(marta.key);
    const renamed = drawn({ ...CRAG, name: 'Kosterlitz sit' });
    expect((await put(luca.key, id, renamed)).res.status).toBe(404);
    await call('DELETE', `/v1/betas/${id}`, undefined, luca.key);
    expect((await put(marta.key, id, renamed)).res.body.beta.name).toBe('Kosterlitz sit');
    expect((await call('GET', '/v1/betas')).body.betas).toHaveLength(1);
    await call('DELETE', `/v1/betas/${id}`, undefined, marta.key);
    expect((await call('GET', `/v1/betas/${id}`)).status).toBe(404);
  });

  it('asks for a place, and puts pins of the same crag together', async () => {
    const { key } = await climber('marta');
    const p = drawn({ name: 'Secret', style: 'lead', crag: 'New wall', location: { refs: [], lat: 45.1, lon: 7.1, coordsFrom: 'map' } });
    const send = async (pin?: { lat: number; lon: number }) => call('PUT', `/v1/betas/${crypto.randomUUID()}`, await published(p, pin), key);
    expect((await send()).body.error).toBe('no-place');
    await send({ lat: 45.1, lon: 7.1 });
    await send({ lat: 45.1011, lon: 7.1009 });
    expect((await call('GET', '/v1/places')).body.places).toEqual([{ key: 'pin:45.1,7.1', name: 'New wall', lat: 45.1, lon: 7.1, count: 2 }]);
  });

  it('joins a pin and the mapped crag of the same name, whichever comes first', async () => {
    const { key } = await climber('marta');
    const pin = { lat: 45.4571, lon: 7.3001 };
    const byHand = drawn({ ...CRAG, location: { refs: [], ...pin, coordsFrom: 'map' } });
    const send = async (p: Project, at?: typeof pin) => call('PUT', `/v1/betas/${crypto.randomUUID()}`, await published(p, at), key);
    await send(byHand, pin);
    await send(drawn());
    await send(byHand, pin);
    expect((await call('GET', '/v1/places')).body.places).toMatchObject([{ key: 'osm:node/1', count: 3 }]);
  });

  it('refuses an empty drawing, a broken one and the eleventh of the day', async () => {
    const { key } = await climber('marta');
    expect((await put(key, undefined, newProject(CRAG))).res.body.error).toBe('empty');
    expect((await call('PUT', `/v1/betas/${crypto.randomUUID()}`, { payload: '1xxxx' }, key)).body.error).toBe('bad-request');
    for (let i = 0; i < PUBLISH_PER_DAY; i++) expect((await put(key)).res.status).toBe(200);
    expect((await put(key)).res).toEqual({ status: 429, body: { error: 'limit' } });
    clock += DAY;
    expect((await put(key)).res.status).toBe(200);
  });

  it('counts one thank you per climber, never the author’s', async () => {
    const marta = await climber('marta');
    const luca = await climber('luca');
    const { id } = await put(marta.key);
    const path = `/v1/betas/${id}/thanks`;
    expect((await call('PUT', path, undefined, marta.key)).status).toBe(400);
    await call('PUT', path, undefined, luca.key);
    expect((await call('PUT', path, undefined, luca.key)).body).toEqual({ thanks: 1 });
    expect((await call('GET', `/v1/betas/${id}`, undefined, luca.key)).body.beta.thanked).toBe(true);
    expect((await call('DELETE', path, undefined, luca.key)).body).toEqual({ thanks: 0 });
  });
});

describe('reports and moderation', () => {
  it('hides a beta after two different people, until it is restored', async () => {
    const marta = await climber('marta');
    const boss = await climber('pietro');
    await makeModerator('pietro');
    const { id } = await put(marta.key);
    const report = (n: number) => call('POST', `/v1/betas/${id}/reports`, reportBody(n));
    const visible = async () => (await call('GET', `/v1/betas/${id}`)).status === 200;
    await report(1);
    await report(1);
    expect(await visible()).toBe(true);
    await report(2);
    expect(await visible()).toBe(false);
    expect((await call('GET', '/v1/places')).body.places).toEqual([]);
    expect((await call('GET', '/v1/me', undefined, marta.key)).body.betas[0].state).toBe('checking');
    // An update does not bring it back.
    await put(marta.key, id);
    expect(await visible()).toBe(false);

    const queue = (await call('GET', '/v1/moderation', undefined, boss.key)).body;
    expect(queue.betas[0].reports).toHaveLength(2);
    expect(JSON.stringify(queue)).not.toContain('device-token');
    const after = await call('POST', `/v1/moderation/betas/${id}`, { action: 'restore' }, boss.key);
    expect(after.body.betas).toEqual([]);
    expect(await visible()).toBe(true);
    // The same two cannot hide it again.
    await report(1);
    await report(2);
    expect(await visible()).toBe(true);
  });

  it('removes with a reason the author can read, blocks a profile and pauses', async () => {
    const marta = await climber('marta');
    const boss = await climber('pietro');
    await makeModerator('pietro');
    const first = await put(marta.key);
    const second = await put(marta.key);
    await call('POST', `/v1/moderation/betas/${first.id}`, { action: 'remove', reason: 'Closed crag' }, boss.key);
    const mine = (await call('GET', '/v1/me', undefined, marta.key)).body.betas;
    expect(mine.find((b: { id: string }) => b.id === first.id)).toMatchObject({ state: 'removed', reason: 'Closed crag' });

    await call('POST', '/v1/moderation/profiles/marta', { blocked: true }, boss.key);
    expect((await call('GET', `/v1/betas/${second.id}`)).status).toBe(404);
    expect((await put(marta.key)).res.body.error).toBe('blocked');
    // A blocked climber can still take the data and leave.
    expect((await call('GET', '/v1/me/export', undefined, marta.key)).status).toBe(200);
    await call('POST', '/v1/moderation/profiles/marta', { blocked: false }, boss.key);

    await call('POST', '/v1/moderation/paused', { paused: true }, boss.key);
    expect((await put(marta.key)).res.body.error).toBe('paused');
    expect((await climber('luca')).res.body.error).toBe('paused');
  });

  it('is closed to everybody else', async () => {
    const { key } = await climber('marta');
    expect((await call('GET', '/v1/moderation', undefined, key)).status).toBe(404);
    expect((await call('POST', '/v1/moderation/paused', { paused: true }, key)).status).toBe(404);
    expect((await call('GET', '/v1/moderation')).status).toBe(401);
  });

  it('forgets old reports and counters', async () => {
    const marta = await climber('marta');
    const boss = await climber('pietro');
    await makeModerator('pietro');
    const { id } = await put(marta.key);
    await call('POST', `/v1/betas/${id}/reports`, reportBody(1));
    await call('POST', `/v1/moderation/betas/${id}`, { action: 'restore' }, boss.key);
    clock += REPORT_KEEP_MS + DAY;
    await cleanUp(env);
    expect((await db.prepare('SELECT * FROM reports').all()).results).toEqual([]);
    expect((await db.prepare('SELECT * FROM limits').all()).results).toEqual([]);
  });

  it('slows down whoever writes too fast', async () => {
    env.allow = async () => false;
    expect((await climber('marta')).res.status).toBe(429);
    expect((await call('GET', '/v1/places')).status).toBe(200);
  });
});
