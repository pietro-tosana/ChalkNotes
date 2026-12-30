// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import {
  CLOCK_SLACK_MS,
  cleanCode,
  cleanUsername,
  CODE_LENGTH,
  fromBase64Url,
  HEADERS,
  KEY_ALGORITHM,
  keyIdOf,
  PAYLOAD_MAX,
  PUBLISH_PER_DAY,
  REPORT_REASONS,
  REPORT_TEXT_MAX,
  REPORTS_TO_HIDE,
  sha256,
  SIGN_ALGORITHM,
  signedText,
  validUsername,
  type ApiErrorCode,
  type HiddenState,
  type ModerationQueue,
  type MyBeta,
  type MyProfile,
  type OpenBeta,
  type PublicBeta,
  type PublicPlace,
  type ReportReason,
} from '../../src/community/protocol';
import { cragOf } from '../../src/catalog/place';
import { canShareBeta, decodeBeta } from '../../src/features/io/betaLink';
import { activeBeta } from '../../src/model/edit';
import { lastMove } from '../../src/model/sequence';
import type { Database } from './db';

/**
 * The community API. Reading is open to anyone; every write is signed with the key of a profile,
 * except a report. It keeps no IP address and logs no request.
 *
 *   GET    /v1/places                        the crags with public betas
 *   GET    /v1/betas[?place=<key>]           the betas of a crag, or the latest
 *   GET    /v1/betas/<id>
 *   PUT    /v1/betas/<id>                    publish or update (the id is made by the app)
 *   DELETE /v1/betas/<id>
 *   PUT    /v1/betas/<id>/thanks · DELETE
 *   POST   /v1/betas/<id>/reports
 *   POST   /v1/profiles                      a new profile · POST /v1/keys: a new device, with the code
 *   GET    /v1/names/<name>                 is it free? · GET /v1/authors?names=a,b: which still exist
 *   GET    /v1/me · DELETE · GET /v1/me/export
 *   GET    /v1/moderation · POST /v1/moderation/betas/<id> · /profiles/<name> · /paused
 */
export interface Env {
  db: Database;
  /** False when this address wrote too much in the last minute. Nothing is stored about it. */
  allow?: (key: string) => Promise<boolean>;
  now?: () => number;
}

const DAY = 24 * 3600_000;
const PROFILES_PER_DAY = 300;
const UPDATES_PER_DAY = 100;
const RECENT = 20;
const PER_PLACE = 200;
const MAX_BODY = PAYLOAD_MAX + 4000;
/** Closed reports are kept this long (privacy page), then deleted. */
export const REPORT_KEEP_MS = 180 * DAY;
/** Pins of the same unmapped crag, dropped by two climbers, are one place (about 300 m). */
const SAME_PIN_DEG = 0.003;

class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
  ) {
    super(code);
  }
}

interface Profile {
  id: string;
  username: string;
  moderator: number;
  blocked: number;
}

interface BetaRow {
  id: string;
  profile_id: string;
  username: string;
  payload: string;
  name: string;
  grade: string | null;
  style: 'boulder' | 'lead';
  area: string | null;
  sector: string | null;
  moves: number;
  notes: number;
  place: string;
  place_name: string;
  lat: number;
  lon: number;
  hidden: number;
  hidden_reason: string | null;
  created_at: number;
  updated_at: number;
  thanks: number;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const publicKey = z.string().min(80).max(100).regex(/^[\w-]+$/);
const hash = z.string().length(43).regex(/^[\w-]+$/);
const signUp = z.object({ username: z.string().max(60), publicKey, recovery: hash });
const recover = z.object({ username: z.string().max(60), publicKey, code: z.string().max(60) });
const publish = z.object({
  payload: z.string().min(2).max(PAYLOAD_MAX),
  /** The position of a crag no catalog has: only when the climber agreed to make it public. */
  pin: z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).optional(),
});
const report = z.object({ reason: z.enum(REPORT_REASONS), text: z.string().trim().max(REPORT_TEXT_MAX).optional(), reporter: z.string().min(16).max(64) });
const review = z.object({ action: z.enum(['restore', 'remove']), reason: z.string().trim().max(300).optional() });

const SELECT_BETA = `SELECT b.*, p.username, (SELECT COUNT(*) FROM thanks t WHERE t.beta_id = b.id) AS thanks
  FROM betas b JOIN profiles p ON p.id = b.profile_id`;
const PUBLIC = 'b.hidden = 0 AND p.blocked = 0';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, PUT, POST, DELETE',
  'access-control-allow-headers': ['content-type', ...Object.values(HEADERS)].join(', '),
  'access-control-max-age': '86400',
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...CORS },
  });

export async function handle(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    return json(await route(request, env));
  } catch (err) {
    if (err instanceof ApiError) return json({ error: err.code }, err.status);
    console.error('Unexpected', err instanceof Error ? err.message : err);
    return json({ error: 'server' satisfies ApiErrorCode }, 500);
  }
}

async function route(request: Request, env: Env): Promise<unknown> {
  const url = new URL(request.url);
  const path = url.pathname.split('/').filter(Boolean);
  const { method } = request;
  if (path[0] !== 'v1') throw new ApiError(404, 'not-found');
  const { db } = env;
  const now = (env.now ?? Date.now)();
  const at = `${method} ${path[1] ?? ''}`;

  if (method !== 'GET' && env.allow && !(await env.allow(request.headers.get('cf-connecting-ip') ?? 'local'))) throw new ApiError(429, 'limit');
  const body = method === 'GET' ? '' : await readBody(request);
  const signature = { request, path: url.pathname + url.search, body, now };
  /** The profile that signed this request; refused without one. */
  const me = () => signer(db, signature);
  const moderator = async () => {
    const p = await me();
    if (!p.moderator) throw new ApiError(404, 'not-found');
    return p;
  };

  switch (at) {
    case 'GET places':
      return { places: await places(db) };
    case 'GET betas': {
      const id = path[2];
      if (!id) {
        const place = url.searchParams.get('place');
        const rows = place
          ? await db.prepare(`${SELECT_BETA} WHERE b.place = ? AND ${PUBLIC} ORDER BY b.name, thanks DESC, b.created_at LIMIT ${PER_PLACE}`).bind(place).all<BetaRow>()
          : await db.prepare(`${SELECT_BETA} WHERE ${PUBLIC} ORDER BY b.created_at DESC LIMIT ${RECENT}`).all<BetaRow>();
        return { betas: rows.results.map(toPublic) };
      }
      const asker = request.headers.get(HEADERS.key) ? await me().catch(() => null) : null;
      const row = await betaRow(db, id);
      const author = row && (await db.prepare('SELECT blocked FROM profiles WHERE id = ?').bind(row.profile_id).first<{ blocked: number }>());
      const mine = !!asker && row?.profile_id === asker.id;
      if (!row || ((row.hidden || author?.blocked) && !mine && !asker?.moderator)) throw new ApiError(404, 'not-found');
      const thanked = asker ? await db.prepare('SELECT 1 AS n FROM thanks WHERE beta_id = ? AND profile_id = ?').bind(id, asker.id).first() : null;
      return { beta: { ...toPublic(row), mine, thanked: !!thanked } satisfies OpenBeta };
    }
    case 'GET names': {
      const name = cleanUsername(decodeURIComponent(path[2] ?? ''));
      return { free: validUsername(name) && !(await nameTaken(db, name)) };
    }
    case 'GET authors': {
      const names = (url.searchParams.get('names') ?? '').split(',').filter(Boolean).slice(0, 50);
      if (!names.length) return { authors: {} };
      const { results } = await db
        .prepare(`SELECT username, created_at FROM profiles WHERE username IN (${names.map(() => '?').join(', ')})`)
        .bind(...names)
        .all<{ username: string; created_at: number }>();
      return { authors: Object.fromEntries(results.map((r) => [r.username, r.created_at])) };
    }
    case 'PUT betas':
      if (path[3] === 'thanks') {
        const p = await active(me());
        const row = await betaRow(db, path[2]);
        if (!row || row.hidden) throw new ApiError(404, 'not-found');
        if (row.profile_id === p.id) throw new ApiError(400, 'bad-request');
        await db.prepare('INSERT OR IGNORE INTO thanks (beta_id, profile_id, created_at) VALUES (?, ?, ?)').bind(row.id, p.id, now).run();
        return { thanks: (await betaRow(db, row.id))?.thanks ?? 0 };
      }
      if (path[3]) break;
      return publishBeta(db, await active(me()), path[2] ?? '', parse(publish, body), now);
    case 'DELETE betas': {
      const p = await me();
      if (path[3] === 'thanks') {
        await db.prepare('DELETE FROM thanks WHERE beta_id = ? AND profile_id = ?').bind(path[2] ?? '', p.id).run();
        return { thanks: (await betaRow(db, path[2]))?.thanks ?? 0 };
      }
      if (path[3]) break;
      await db.prepare('DELETE FROM betas WHERE id = ? AND profile_id = ?').bind(path[2] ?? '', p.id).run();
      return {};
    }
    case 'POST betas': {
      if (path[3] !== 'reports') break;
      const r = parse(report, body);
      const row = await betaRow(db, path[2]);
      if (!row || row.hidden === 2) throw new ApiError(404, 'not-found');
      await db
        .prepare('INSERT OR IGNORE INTO reports (id, beta_id, reporter, reason, text, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), row.id, await sha256(`${r.reporter} ${row.id}`), r.reason, r.text || null, now)
        .run();
      await db
        .prepare('UPDATE betas SET hidden = 1 WHERE id = ? AND hidden = 0 AND (SELECT COUNT(*) FROM reports WHERE beta_id = ? AND closed_at IS NULL) >= ?')
        .bind(row.id, row.id, REPORTS_TO_HIDE)
        .run();
      return {};
    }
    case 'POST profiles': {
      const s = parse(signUp, body);
      await checkSignature(signature, s.publicKey);
      const username = cleanUsername(s.username);
      if (!validUsername(username)) throw new ApiError(400, 'name-invalid');
      await notPaused(db);
      if (await nameTaken(db, username)) throw new ApiError(409, 'name-taken');
      await count(db, 'profiles', PROFILES_PER_DAY, now);
      const id = crypto.randomUUID();
      try {
        await db.batch([
          db.prepare('INSERT INTO profiles (id, username, recovery, created_at) VALUES (?, ?, ?, ?)').bind(id, username, s.recovery, now),
          addKey(db, await keyIdOf(s.publicKey), id, s.publicKey, now),
        ]);
      } catch (err) {
        // Two phones asked for the same name at once: the second one is told.
        if (/UNIQUE/i.test(String(err))) throw new ApiError(409, 'name-taken');
        throw err;
      }
      return { username };
    }
    case 'POST keys': {
      const r = parse(recover, body);
      await checkSignature(signature, r.publicKey);
      const username = cleanUsername(r.username);
      const code = cleanCode(r.code);
      const p = await db.prepare('SELECT id, recovery FROM profiles WHERE username = ?').bind(username).first<{ id: string; recovery: string }>();
      // The same answer for a wrong name and a wrong code.
      if (code.length !== CODE_LENGTH || !p || p.recovery !== (await sha256(code))) throw new ApiError(403, 'wrong-code');
      await db.prepare('INSERT OR IGNORE INTO keys (id, profile_id, public_key, created_at) VALUES (?, ?, ?, ?)').bind(await keyIdOf(r.publicKey), p.id, r.publicKey, now).run();
      return { username };
    }
    case 'GET me': {
      const p = await me();
      if (path[2] === 'export') return exportOf(db, p);
      const rows = await db.prepare(`${SELECT_BETA} WHERE b.profile_id = ? ORDER BY b.created_at DESC`).bind(p.id).all<BetaRow>();
      return { username: p.username, moderator: !!p.moderator, blocked: !!p.blocked, betas: rows.results.map(toMine) } satisfies MyProfile;
    }
    case 'DELETE me': {
      const p = await me();
      // Keys, betas, thanks (given and received) and reports on the betas go with it.
      await db.prepare('DELETE FROM profiles WHERE id = ?').bind(p.id).run();
      // A moderator's name is given to nobody else: the deploy names moderators by username.
      if (p.moderator) await db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, '1')").bind(`reserved:${p.username}`).run();
      return {};
    }
    case 'GET moderation':
      await moderator();
      return queue(db);
    case 'POST moderation':
      await moderator();
      return moderate(db, path[2], decodeURIComponent(path[3] ?? ''), body, now);
  }
  throw new ApiError(404, 'not-found');
}

const nameTaken = async (db: Database, name: string) =>
  !!(await db.prepare('SELECT 1 AS n FROM profiles WHERE username = ? UNION SELECT 1 FROM settings WHERE key = ?').bind(name, `reserved:${name}`).first());

/* ─────────────────────────── Signatures ─────────────────────────── */

interface Signed {
  request: Request;
  path: string;
  body: string;
  now: number;
}

async function checkSignature({ request, path, body, now }: Signed, key: string): Promise<void> {
  const time = request.headers.get(HEADERS.time) ?? '';
  const signature = request.headers.get(HEADERS.signature) ?? '';
  let ok = false;
  try {
    const k = await crypto.subtle.importKey('raw', fromBase64Url(key), KEY_ALGORITHM, false, ['verify']);
    ok = await crypto.subtle.verify(SIGN_ALGORITHM, k, fromBase64Url(signature), await signedText(request.method, path, time, body));
  } catch {
    // Not a key or not a signature.
  }
  if (!ok) throw new ApiError(401, 'bad-signature');
  if (!(Math.abs(now - Number(time)) <= CLOCK_SLACK_MS)) throw new ApiError(401, 'clock');
}

async function signer(db: Database, signed: Signed): Promise<Profile> {
  const row = await db
    .prepare('SELECT p.id, p.username, p.moderator, p.blocked, k.public_key FROM keys k JOIN profiles p ON p.id = k.profile_id WHERE k.id = ?')
    .bind(signed.request.headers.get(HEADERS.key) ?? '')
    .first<Profile & { public_key: string }>();
  if (!row) throw new ApiError(401, 'no-profile');
  await checkSignature(signed, row.public_key);
  return row;
}

async function active(profile: Promise<Profile>): Promise<Profile> {
  const p = await profile;
  if (p.blocked) throw new ApiError(403, 'blocked');
  return p;
}

const addKey = (db: Database, id: string, profileId: string, key: string, now: number) =>
  db.prepare('INSERT INTO keys (id, profile_id, public_key, created_at) VALUES (?, ?, ?, ?)').bind(id, profileId, key, now);

/* ─────────────────────────── Requests ─────────────────────────── */

async function readBody(request: Request): Promise<string> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) throw new ApiError(413, 'bad-request');
  const text = await request.text();
  if (text.length > MAX_BODY) throw new ApiError(413, 'bad-request');
  return text;
}

function parse<T>(schema: z.ZodType<T>, body: string): T {
  try {
    return schema.parse(JSON.parse(body));
  } catch {
    throw new ApiError(400, 'bad-request');
  }
}

/** One more today; refused over `max`. */
async function count(db: Database, key: string, max: number, now: number): Promise<void> {
  const row = await db
    .prepare('INSERT INTO limits (key, day, n) VALUES (?, ?, 1) ON CONFLICT (key, day) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(key, Math.floor(now / DAY))
    .first<{ n: number }>();
  if ((row?.n ?? 0) > max) throw new ApiError(429, 'limit');
}

const isPaused = async (db: Database) => (await db.prepare("SELECT value FROM settings WHERE key = 'paused'").first<{ value: string }>())?.value === '1';

async function notPaused(db: Database): Promise<void> {
  if (await isPaused(db)) throw new ApiError(503, 'paused');
}

/* ─────────────────────────── Betas ─────────────────────────── */

const betaRow = (db: Database, id: string | undefined) =>
  db.prepare(`${SELECT_BETA} WHERE b.id = ?`).bind(id ?? '').first<BetaRow>();

const toPublic = (r: BetaRow): PublicBeta => ({
  id: r.id,
  author: r.username,
  payload: r.payload,
  name: r.name,
  ...(r.grade ? { grade: r.grade } : {}),
  style: r.style,
  ...(r.area ? { area: r.area } : {}),
  ...(r.sector ? { sector: r.sector } : {}),
  moves: r.moves,
  notes: !!r.notes,
  place: { key: r.place, name: r.place_name, lat: r.lat, lon: r.lon },
  thanks: r.thanks,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const STATES: readonly HiddenState[] = ['public', 'checking', 'removed'];
const toMine = (r: BetaRow): MyBeta => ({
  ...toPublic(r),
  state: STATES[r.hidden] ?? 'checking',
  ...(r.hidden_reason ? { reason: r.hidden_reason } : {}),
});

async function places(db: Database): Promise<PublicPlace[]> {
  const rows = await db
    .prepare(
      `SELECT b.place, MAX(b.place_name) AS name, MAX(b.area) AS area, AVG(b.lat) AS lat, AVG(b.lon) AS lon, COUNT(*) AS n
       FROM betas b JOIN profiles p ON p.id = b.profile_id WHERE ${PUBLIC} GROUP BY b.place`,
    )
    .all<{ place: string; name: string; area: string | null; lat: number; lon: number; n: number }>();
  return rows.results.map((r) => ({ key: r.place, name: r.name, ...(r.area ? { area: r.area } : {}), lat: r.lat, lon: r.lon, count: r.n }));
}

/**
 * Publishes or updates. What the lists show (name, grade, crag, moves) is read here from the beta
 * itself, so it cannot say something else; opening it also checks that every app can.
 */
async function publishBeta(db: Database, p: Profile, id: string, { payload, pin }: z.infer<typeof publish>, now: number): Promise<unknown> {
  if (!uuid.test(id)) throw new ApiError(400, 'bad-request');
  await notPaused(db);
  const { project } = await decodeBeta(payload).catch(() => {
    throw new ApiError(400, 'bad-request');
  });
  if (!canShareBeta(project)) throw new ApiError(400, 'empty');
  const old = await db.prepare('SELECT profile_id, hidden FROM betas WHERE id = ?').bind(id).first<{ profile_id: string; hidden: number }>();
  if (old && old.profile_id !== p.id) throw new ApiError(404, 'not-found');
  await count(db, `${old ? 'update' : 'publish'}:${p.id}`, old ? UPDATES_PER_DAY : PUBLISH_PER_DAY, now);

  const { meta } = project;
  const beta = activeBeta(project);
  const place = await placeOf(db, project.meta, pin);
  const notes = [...beta.nodes, ...beta.markers].some((i) => i.note);
  const values = [payload, meta.name, meta.grade ?? null, meta.style, meta.area ?? null, meta.sector ?? null, lastMove(beta), notes ? 1 : 0, place.key, place.name, place.lat, place.lon, now];
  if (old) {
    await db
      .prepare(
        `UPDATE betas SET payload = ?, name = ?, grade = ?, style = ?, area = ?, sector = ?, moves = ?, notes = ?, place = ?, place_name = ?, lat = ?, lon = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(...values, id)
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO betas (payload, name, grade, style, area, sector, moves, notes, place, place_name, lat, lon, updated_at, id, profile_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(...values, id, p.id, now)
      .run();
  }
  return { beta: toMine((await betaRow(db, id))!) };
}

const NEAR = 'lat BETWEEN ? AND ? AND lon BETWEEN ? AND ?';
const around = ({ lat, lon }: { lat: number; lon: number }) => [lat - SAME_PIN_DEG, lat + SAME_PIN_DEG, lon - SAME_PIN_DEG, lon + SAME_PIN_DEG];

type Meta = Awaited<ReturnType<typeof decodeBeta>>['project']['meta'];

async function placeOf(db: Database, meta: Meta, pin: { lat: number; lon: number } | undefined): Promise<{ key: string; name: string; lat: number; lon: number }> {
  const crag = cragOf(meta.location);
  const name = meta.crag ?? crag?.name ?? meta.area ?? meta.name;
  if (crag?.lat !== undefined && crag.lon !== undefined) {
    const place = { key: `${crag.source}:${crag.id}`, name: crag.name || name, lat: crag.lat, lon: crag.lon };
    // Pins dropped there under the same name, before anybody linked the crag, join it.
    await db
      .prepare(`UPDATE betas SET place = ?, place_name = ?, lat = ?, lon = ? WHERE place LIKE 'pin:%' AND place_name = ? AND ${NEAR}`)
      .bind(place.key, place.name, place.lat, place.lon, place.name, ...around(place))
      .run();
    return place;
  }
  if (!pin) throw new ApiError(400, 'no-place');
  const near = await db
    .prepare(`SELECT place, place_name, lat, lon FROM betas WHERE (place LIKE 'pin:%' OR place_name = ?) AND ${NEAR} ORDER BY place LIKE 'pin:%', created_at LIMIT 1`)
    .bind(name, ...around(pin))
    .first<{ place: string; place_name: string; lat: number; lon: number }>();
  if (near) return { key: near.place, name: near.place_name, lat: near.lat, lon: near.lon };
  // ~10 m is enough to find a crag.
  const lat = Math.round(pin.lat * 1e4) / 1e4;
  const lon = Math.round(pin.lon * 1e4) / 1e4;
  return { key: `pin:${lat},${lon}`, name, lat, lon };
}

/* ─────────────────────────── Own data, moderation ─────────────────────────── */

async function exportOf(db: Database, p: Profile): Promise<unknown> {
  const [profile, keys, betas, thanks] = [
    await db.prepare('SELECT username, created_at FROM profiles WHERE id = ?').bind(p.id).first(),
    await db.prepare('SELECT public_key, created_at FROM keys WHERE profile_id = ?').bind(p.id).all(),
    await db.prepare(`${SELECT_BETA} WHERE b.profile_id = ? ORDER BY b.created_at`).bind(p.id).all<BetaRow>(),
    await db.prepare('SELECT beta_id, created_at FROM thanks WHERE profile_id = ?').bind(p.id).all(),
  ];
  return { profile, devices: keys.results, betas: betas.results.map(toMine), thanksGiven: thanks.results };
}

async function queue(db: Database): Promise<ModerationQueue> {
  const rows = await db
    .prepare(
      `${SELECT_BETA.replace('p.username', 'p.username, p.blocked')}
       WHERE b.hidden > 0 OR EXISTS (SELECT 1 FROM reports r WHERE r.beta_id = b.id AND r.closed_at IS NULL)
       ORDER BY b.hidden = 2, b.hidden DESC, b.updated_at DESC LIMIT 100`,
    )
    .all<BetaRow & { blocked: number }>();
  const reports = await db
    .prepare('SELECT beta_id, reason, text, created_at FROM reports WHERE closed_at IS NULL ORDER BY created_at LIMIT 1000')
    .all<{ beta_id: string; reason: ReportReason; text: string | null; created_at: number }>();
  return {
    paused: await isPaused(db),
    betas: rows.results.map((r) => ({
      ...toMine(r),
      authorBlocked: !!r.blocked,
      reports: reports.results
        .filter((x) => x.beta_id === r.id)
        .map((x) => ({ reason: x.reason, ...(x.text ? { text: x.text } : {}), createdAt: x.created_at })),
    })),
  };
}

async function moderate(db: Database, what: string | undefined, id: string, body: string, now: number): Promise<unknown> {
  if (what === 'paused') {
    const { paused } = parse(z.object({ paused: z.boolean() }), body);
    await db.prepare("INSERT INTO settings (key, value) VALUES ('paused', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(paused ? '1' : '0').run();
  } else if (what === 'profiles') {
    const { blocked } = parse(z.object({ blocked: z.boolean() }), body);
    await db.prepare('UPDATE profiles SET blocked = ? WHERE username = ? AND moderator = 0').bind(blocked ? 1 : 0, id).run();
  } else if (what === 'betas') {
    const { action, reason } = parse(review, body);
    await db.batch([
      db.prepare('UPDATE betas SET hidden = ?, hidden_reason = ? WHERE id = ?').bind(action === 'remove' ? 2 : 0, action === 'remove' ? (reason ?? null) : null, id),
      db.prepare('UPDATE reports SET closed_at = ? WHERE beta_id = ? AND closed_at IS NULL').bind(now, id),
    ]);
  } else {
    throw new ApiError(404, 'not-found');
  }
  return queue(db);
}

/** Once a day: old counters and the reports closed long ago. */
export async function cleanUp({ db, now = Date.now }: Env): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM limits WHERE day < ?').bind(Math.floor(now() / DAY) - 1),
    db.prepare('DELETE FROM reports WHERE closed_at < ?').bind(now() - REPORT_KEEP_MS),
  ]);
}
