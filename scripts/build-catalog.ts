// SPDX-License-Identifier: MPL-2.0
/**
 * Builds the static crag catalog (src/catalog/static.ts) from OpenStreetMap: every named crag,
 * boulder area and climbing area in the world, plus the rock faces tagged sport=climbing, with
 * their parent areas. A few Overpass queries a week from GitHub Actions (one per region) instead
 * of one per search from every phone.
 *
 *   npx tsx scripts/build-catalog.ts <out dir> [elements.json]
 *
 * The optional file is a saved Overpass answer (for tests and offline runs). Exits non-zero when
 * the answer looks broken (too few places), so the deploy keeps last week's catalog.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CLIFF_NATURAL, osmKind, OVERPASS_ENDPOINTS, parseOverpass, type OsmElement } from '../src/catalog/osm';
import { buildCatalog } from '../src/catalog/static';

const ATTRIBUTION = 'Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)';
/** A world build has tens of thousands of places: far fewer means a truncated answer. */
const MIN_PLACES = Number(process.env.CATALOG_MIN_PLACES ?? 5000);

/** West, south, east, north. */
type Box = [number, number, number, number];

/**
 * The world in 45° cells, asked one at a time: a single world query asks the public servers for
 * more time and memory than they give when busy (the first run was turned away). Empty cells
 * (oceans) answer in a second.
 */
export const REGIONS: Box[] = [];
for (let s = -90; s < 90; s += 45) for (let w = -180; w < 180; w += 45) REGIONS.push([w, s, w + 45, s + 45]);

/**
 * Places (nodes and ways: tags and centre) in a box, then every climbing relation that is a place
 * or holds one, two levels up, so each place finds its parents (also outside the box).
 */
export function regionQuery([w, s, e, n]: Box): string {
  const box = `(${s},${w},${n},${e})`;
  return (
    '[out:json][timeout:240];' +
    `(nwr["climbing"~"^(area|crag|boulder)$"]["name"]${box};nwr["sport"~"climbing"]["natural"~"${CLIFF_NATURAL}"]["name"]${box};)->.p;` +
    '(node.p;way.p;)->.nw;.nw out tags center qt;' +
    '(rel.p;rel(bn.p)["climbing"];rel(bw.p)["climbing"];rel(br.p)["climbing"];)->.r1;' +
    '(.r1;rel(br.r1)["climbing"];)->.r2;.r2 out center qt;'
  );
}

/**
 * The app's servers, then VK Maps' public world instance (listed on the OSM wiki), for the weekly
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
      'User-Agent': 'ChalkNotes crag catalog (weekly, https://github.com/pietro-tosana/ChalkNotes)',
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

/** One region: each server in turn, three rounds, waiting longer each time (busy servers recover). */
async function fetchRegion(box: Box): Promise<OsmElement[]> {
  const query = regionQuery(box);
  const failures: string[] = [];
  for (let round = 0; round < 3; round++) {
    if (round) await sleep(round * 60_000);
    for (const url of BUILD_ENDPOINTS) {
      const host = new URL(url).host;
      try {
        return await ask(url, query);
      } catch (err) {
        const why = err instanceof Error ? err.message : String(err);
        console.warn(`  ${host}: ${why}`);
        failures.push(`${host}: ${why}`);
      }
    }
  }
  throw new Error(`No Overpass server answered for ${box.join(',')}. Last: ${failures.at(-1)}`);
}

/** Every region, one after the other (the public servers allow two queries at a time per IP). */
async function fetchWorld(): Promise<OsmElement[]> {
  const byId = new Map<string, OsmElement>();
  for (const [i, box] of REGIONS.entries()) {
    const t0 = Date.now();
    const found = await fetchRegion(box);
    for (const el of found) byId.set(`${el.type}/${el.id}`, el);
    console.log(`${i + 1}/${REGIONS.length} [${box.join(',')}]: ${found.length} elements in ${Math.round((Date.now() - t0) / 1000)} s`);
    await sleep(2_000);
  }
  return [...byId.values()];
}

function write(path: string, data: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data));
}

async function main() {
  const [out, saved] = process.argv.slice(2);
  if (!out) throw new Error('Usage: build-catalog.ts <out dir> [elements.json]');
  const elements: OsmElement[] = saved ? (JSON.parse(readFileSync(saved, 'utf8')) as { elements: OsmElement[] }).elements : await fetchWorld();
  console.log(`${elements.length} elements`);

  const places = parseOverpass(elements, (el) => {
    const kind = osmKind(el.tags);
    return !!kind && kind !== 'route';
  });
  const catalog = buildCatalog(places, new Date().toISOString().slice(0, 10), ATTRIBUTION);
  console.log(`${catalog.index.count} places in ${catalog.index.tiles.length} tiles`);
  if (catalog.index.count < MIN_PLACES) throw new Error(`Only ${catalog.index.count} places: not publishing this build.`);

  write(join(out, 'index.json'), catalog.index);
  write(join(out, 'names.json'), catalog.names);
  for (const [key, tile] of Object.entries(catalog.tiles)) write(join(out, `${key}.json`), tile);
}

// Run as a script, not when a test imports the helpers.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
