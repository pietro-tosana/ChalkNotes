// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The same API on Node and its own SQLite, without Cloudflare: for development, the e2e tests and
 * a self-hosted server.   npm run community            (server/.data/community.db, port 8787)
 * COMMUNITY_DB=:memory: or a file, COMMUNITY_PORT, COMMUNITY_MODERATORS=name,name.
 * Put it behind an HTTPS proxy to use it from a phone.
 */
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanUp, handle } from './src/api';
import { openSqlite } from './src/sqlite';

const here = dirname(fileURLToPath(import.meta.url));
const file = process.env.COMMUNITY_DB ?? join(here, '.data', 'community.db');
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
const env = { db: openSqlite(file, join(here, 'migrations')) };
const port = Number(process.env.COMMUNITY_PORT ?? 8787);
const moderators = (process.env.COMMUNITY_MODERATORS ?? '').split(',').filter(Boolean);

createServer((req, res) => {
  void (async () => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
    const body = Buffer.concat(chunks).toString();
    const answer = await handle(new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers, ...(body ? { body } : {}) }), env);
    // A moderator is named by who runs the server, once the profile exists.
    for (const name of moderators) await env.db.prepare('UPDATE profiles SET moderator = 1 WHERE username = ?').bind(name).run();
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(await answer.text());
  })().catch((err: unknown) => {
    console.error(err);
    res.writeHead(500).end();
  });
}).listen(port, () => console.log(`Community server on http://localhost:${port}`));

setInterval(() => void cleanUp(env), 24 * 3600_000).unref();
