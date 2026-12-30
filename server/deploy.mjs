// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Puts the community server on Cloudflare: `node server/deploy.mjs beta` or `… preview`, with
 * CLOUDFLARE_API_TOKEN (Workers Scripts: Edit, D1: Edit) and CLOUDFLARE_ACCOUNT_ID. Run by the
 * deploy workflow on every push; safe to run again. The first time it makes the database, kept in
 * the EU: that can only be chosen when it is made. The preview has its own server and data.
 *
 * COMMUNITY_MODERATORS (names separated by commas) may review reports. Set it only after the
 * profile exists in the app: a name nobody has yet could be taken by anyone.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const WRANGLER = 'wrangler@4.177.0';
const channel = process.argv[2];
if (channel !== 'beta' && channel !== 'preview') throw new Error('Say which one: beta or preview');
// A secret pasted with a space or a new line at the end still works (wrangler reads these too).
for (const name of ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']) process.env[name] = (process.env[name] ?? '').trim();

const here = fileURLToPath(new URL('.', import.meta.url));
const suffix = channel === 'preview' ? '-dev' : '';
const generated = `wrangler.${channel}.generated.json`;

const wrangler = (args, quiet = false) =>
  execFileSync('npx', ['--yes', WRANGLER, ...args], { cwd: here, encoding: 'utf8', stdio: ['ignore', quiet ? 'pipe' : 'inherit', 'inherit'] });

const config = JSON.parse(readFileSync(`${here}wrangler.json`, 'utf8'));
config.name += suffix;
const db = config.d1_databases[0];
db.database_name += suffix;

const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/workers/subdomain`, {
  headers: { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` },
});
const subdomain = (await res.json())?.result?.subdomain;
if (!subdomain) throw new Error('No workers.dev subdomain: open Workers & Pages once in the Cloudflare dashboard');
const url = `https://${config.name}.${subdomain}.workers.dev`;

const find = () => JSON.parse(wrangler(['d1', 'list', '--json'], true)).find((d) => d.name === db.database_name);
let found = find();
if (!found) {
  wrangler(['d1', 'create', db.database_name, '--jurisdiction', 'eu']);
  found = find();
}
if (!found) throw new Error(`No database ${db.database_name}`);
db.database_id = found.uuid;
if (channel === 'preview') config.ratelimits[0].namespace_id = '1002';
writeFileSync(`${here}${generated}`, JSON.stringify(config, null, 2));

wrangler(['d1', 'migrations', 'apply', 'DB', '--remote', '--config', generated]);
wrangler(['deploy', '--config', generated]);

const moderators = (process.env.COMMUNITY_MODERATORS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
if (!moderators.every((m) => /^[a-z0-9_]+$/.test(m))) throw new Error('COMMUNITY_MODERATORS: names separated by commas');
const names = moderators.map((m) => `'${m}'`).join(', ');
wrangler(['d1', 'execute', 'DB', '--remote', '--yes', '--config', generated, '--command', `UPDATE profiles SET moderator = (username IN (${names || "''"}))`]);

console.log(url);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${channel}=${url}\n`);
