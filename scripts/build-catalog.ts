// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Builds the static crag catalog (src/catalog/static.ts) from OpenStreetMap: every named crag,
 * boulder area and climbing area in the world, plus the rock faces tagged sport=climbing, with
 * their parent areas, and every named route. A few Overpass queries a year from GitHub Actions (one per region) instead
 * of one per search from every phone.
 *
 *   npx tsx scripts/build-catalog.ts <out dir> [elements.json]
 *
 * The optional file is a saved Overpass answer (for tests and offline runs). Exits non-zero when
 * the answer looks broken (too few places), so the deploy keeps the last catalog.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CLIFF_NATURAL, osmKind, OVERPASS_ENDPOINTS, parseOverpass, type OsmElement } from '../src/catalog/osm';
import { buildCatalog } from '../src/catalog/static';

const ATTRIBUTION = 'Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)';
/** A world build has tens of thousands of places: far fewer means a truncated answer. */
const MIN_PLACES = Number(process.env.CATALOG_MIN_PLACES ?? 5000);
/** Named routes: about 59,000 in the world in December 2026. */
const MIN_ROUTES = Number(process.env.CATALOG_MIN_ROUTES ?? 20_000);

/** West, south, east, north. */
type Box = [number, number, number, number];

/**
 * The world in 45° cells, asked one at a time: a single world query asks the public servers for
 * more time and memory than they give when busy (the first run was turned away). Empty cells
 * (oceans) answer in a second.
 */
export const REGIONS: Box[] = [];
for (let s = -90; s < 90; s += 45) for (let w = -180; w < 180; w += 45) REGIONS.push([w, s, w + 45, s + 45]);

/** The file an answer is kept in between runs. */
export function cellFile([w, s, e, n]: Box): string {
  return `${w}_${s}_${e}_${n}.json`;
}

/**
 * Places (nodes and ways: tags and centre) in a box, then every climbing relation that is a place
 * or holds one, two levels up, so each place finds its parents (also outside the box).
 */
export function regionQuery([w, s, e, n]: Box): string {
  const box = `(${s},${w},${n},${e})`;
  return (
    '[out:json][timeout:240];' +
    // Exact tag values only: they come straight from the tag index, where a regex on "sport" scans
    // every sport-tagged object of the cell and timed out on busy servers (South America, Dec 2026).
    `(nwr["climbing"="area"]["name"]${box};nwr["climbing"="crag"]["name"]${box};nwr["climbing"="boulder"]["name"]${box};` +
    `nwr["sport"="climbing"]["natural"~"${CLIFF_NATURAL}"]["name"]${box};)->.p;` +
    '(node.p;way.p;)->.nw;.nw out tags center qt;' +
    '(rel.p;rel(bn.p)["climbing"];rel(bw.p)["climbing"];rel(br.p)["climbing"];)->.r1;' +
    '(.r1;rel(br.r1)["climbing"];)->.r2;.r2 out center qt;'
  );
}

/** Routes are a light query (exact tags, no relations): the world in 90° cells. */
export const ROUTE_REGIONS: Box[] = [];
for (let s = -90; s < 90; s += 90) for (let w = -180; w < 180; w += 90) ROUTE_REGIONS.push([w, s, w + 90, s + 90]);

/**
 * The named routes in a box, tags and position. Their crags come with the places: a crag relation
 * is saved with its members, which is where the parser finds the parents of a route.
 */
export function routesQuery([w, s, e, n]: Box): string {
  const box = `(${s},${w},${n},${e})`;
  return (
    '[out:json][timeout:240];' +
    `(nwr["climbing"="route_bottom"]["name"]${box};nwr["climbing"="route"]["name"]${box};);out tags center qt;`
  );
}

/** Every question of a build: what to ask and the file its answer is saved in. */
export const JOBS = [
  ...REGIONS.map((box) => ({ query: regionQuery(box), file: cellFile(box) })),
  ...ROUTE_REGIONS.map((box) => ({ query: routesQuery(box), file: `routes_${cellFile(box)}` })),
];

/**
 * The app's servers, then VK Maps' public world instance (listed on the OSM wiki), for the yearly
 * build only: the busy public servers turn GitHub's shared runner addresses away first.
 */
export const BUILD_ENDPOINTS = [...OVERPASS_ENDPOINTS, 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What the server said, short: Overpass errors come as HTML or XML with the reason inside. */
export function reasonOf(body: string): string {
  const text = body
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  const error = /(runtime error|error)[:\s].*/i.exec(text)?.[0] ?? text;
  return error.slice(0, 300);
}

async function ask(url: string, query: string): Promise<OsmElement[]> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'ChalkNotes crag catalog (yearly, https://github.com/pietro-tosana/ChalkNotes)',
    },
    body: 'data=' + encodeURIComponent(query),
    signal: AbortSignal.timeout(5 * 60_000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${reasonOf(body)}`);
  let json: { elements?: OsmElement[]; remark?: string };
  try {
    json = JSON.parse(body) as typeof json;
  } catch {
    throw new Error(`not JSON: ${reasonOf(body)}`);
  }
  // A timeout or out-of-memory inside the query still answers 200, with a remark.
  if (json.remark && /error/i.test(json.remark)) throw new Error(`remark: ${json.remark}`);
  return json.elements ?? [];
}

/**
 * How long the whole build may keep trying, in minutes: long on the daily schedule and on a manual
 * run (busy servers recover within hours), short on a push so the deploy is not held up.
 */
const BUDGET_MIN = Number(process.env.CATALOG_BUDGET_MIN ?? 10);

/** The pause before the next round over every server: 30 s, doubling, at most 8 min. */
export const backoffMs = (round: number) => Math.min(30_000 * 2 ** round, 8 * 60_000);

/** One question: each server in turn, round after round with growing pauses, until the deadline. */
async function fetchJob({ query, file }: (typeof JOBS)[number], deadline: number): Promise<OsmElement[]> {
  let last = '';
  for (let round = 0; ; round++) {
    for (const url of BUILD_ENDPOINTS) {
      const host = new URL(url).host;
      try {
        return await ask(url, query);
      } catch (err) {
        last = `${host}: ${err instanceof Error ? err.message : String(err)}`;
        console.warn(`  ${last}`);
      }
    }
    const wait = backoffMs(round);
    if (Date.now() + wait > deadline) break;
    console.warn(`  all servers refused: next round in ${wait / 1000} s`);
    await sleep(wait);
  }
  throw new Error(`No Overpass server answered for ${file} within ${BUDGET_MIN} min. Last: ${last}`);
}

/** A cell fetched less than a week ago is reused: a run that stops half way is picked up by the next. */
export const CELL_MAX_AGE_MS = 7 * 24 * 3600_000;


interface SavedCell {
  fetched: string;
  elements: OsmElement[];
}

/** A saved cell that is still fresh, or null. */
export function freshCell(path: string, now = Date.now()): OsmElement[] | null {
  if (!existsSync(path)) return null;
  try {
    const saved = JSON.parse(readFileSync(path, 'utf8')) as SavedCell;
    return now - Date.parse(saved.fetched) < CELL_MAX_AGE_MS ? saved.elements : null;
  } catch {
    return null;
  }
}

/**
 * Every question, one after the other (the public servers allow two queries at a time per IP).
 * With `cellsDir` (CATALOG_CELLS_DIR, kept by the workflow between runs) each answer is saved as
 * soon as it arrives and fresh ones are not asked again.
 */
async function fetchWorld(cellsDir?: string): Promise<OsmElement[]> {
  const byId = new Map<string, OsmElement>();
  const deadline = Date.now() + BUDGET_MIN * 60_000;
  let reused = 0;
  for (const [i, job] of JOBS.entries()) {
    const path = cellsDir ? join(cellsDir, job.file) : null;
    const t0 = Date.now();
    let found = path ? freshCell(path) : null;
    if (found) reused++;
    else {
      found = await fetchJob(job, deadline);
      if (path && cellsDir) {
        write(path, { fetched: new Date().toISOString(), elements: found } satisfies SavedCell);
        // Tells the workflow that the saved cells changed and must be kept.
        writeFileSync(join(cellsDir, '.updated'), new Date().toISOString());
      }
      await sleep(2_000);
    }
    for (const el of found) byId.set(`${el.type}/${el.id}`, el);
    console.log(`${i + 1}/${JOBS.length} ${job.file}: ${found.length} elements in ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  if (reused) console.log(`${reused} cells reused from earlier runs`);
  return [...byId.values()];
}

function write(path: string, data: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data));
}

async function main() {
  const [out, saved] = process.argv.slice(2);
  if (!out) throw new Error('Usage: build-catalog.ts <out dir> [elements.json]');
  const elements: OsmElement[] = saved ? (JSON.parse(readFileSync(saved, 'utf8')) as { elements: OsmElement[] }).elements : await fetchWorld(process.env.CATALOG_CELLS_DIR || undefined);
  console.log(`${elements.length} elements`);

  const places = parseOverpass(elements, (el) => !!osmKind(el.tags));
  const catalog = buildCatalog(places, new Date().toISOString().slice(0, 10), ATTRIBUTION);
  const routes = catalog.index.routes?.count ?? 0;
  console.log(`${catalog.index.count} places in ${catalog.index.tiles.length} tiles, ${routes} routes in ${Object.keys(catalog.routeTiles).length} tiles`);
  if (catalog.index.count < MIN_PLACES) throw new Error(`Only ${catalog.index.count} places: not publishing this build.`);
  if (routes < MIN_ROUTES) throw new Error(`Only ${routes} routes: not publishing this build.`);

  write(join(out, 'index.json'), catalog.index);
  write(join(out, 'names.json'), catalog.names);
  for (const [key, tile] of Object.entries(catalog.tiles)) write(join(out, `${key}.json`), tile);
  for (const [key, tile] of Object.entries(catalog.routeTiles)) write(join(out, 'routes', `${key}.json`), tile);
}

// Run as a script, not when a test imports the helpers.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
