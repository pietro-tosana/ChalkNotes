// SPDX-License-Identifier: MPL-2.0
/**
 * Builds the static crag catalog (src/catalog/static.ts) from OpenStreetMap: every named crag,
 * boulder area and climbing area in the world, plus the rock faces tagged sport=climbing, with
 * their parent areas. One Overpass query a week from GitHub Actions instead of one per search
 * from every phone.
 *
 *   npx tsx scripts/build-catalog.ts <out dir> [elements.json]
 *
 * The optional file is a saved Overpass answer (for tests and offline runs). Exits non-zero when
 * the answer looks broken (too few places), so the deploy keeps last week's catalog.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CLIFF_NATURAL, osmKind, OVERPASS_ENDPOINTS, parseOverpass, type OsmElement } from '../src/catalog/osm';
import { buildCatalog } from '../src/catalog/static';

const ATTRIBUTION = 'Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)';
/** A world build has tens of thousands of places: far fewer means a truncated answer. */
const MIN_PLACES = Number(process.env.CATALOG_MIN_PLACES ?? 5000);

/**
 * Places (nodes and ways: tags and centre), then every climbing relation that is a place or holds
 * one, two levels up, with its members so each place finds its parents.
 */
export const WORLD_QUERY =
  '[out:json][timeout:900][maxsize:1073741824];' +
  `(nwr["climbing"~"^(area|crag|boulder)$"]["name"];nwr["sport"~"climbing"]["natural"~"${CLIFF_NATURAL}"]["name"];)->.p;` +
  '(node.p;way.p;)->.nw;.nw out tags center qt;' +
  '(rel.p;rel(bn.p)["climbing"];rel(bw.p)["climbing"];rel(br.p)["climbing"];)->.r1;' +
  '(.r1;rel(br.r1)["climbing"];)->.r2;.r2 out center qt;';

async function fetchWorld(): Promise<OsmElement[]> {
  let last = '';
  for (const url of OVERPASS_ENDPOINTS) {
    try {
      console.log(`Overpass: ${url}`);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'ChalkNotes crag catalog (weekly, https://github.com/pietro-tosana/ChalkNotes)',
        },
        body: 'data=' + encodeURIComponent(WORLD_QUERY),
        signal: AbortSignal.timeout(20 * 60_000),
      });
      if (!res.ok) {
        last = `HTTP ${res.status}`;
        continue;
      }
      const json = (await res.json()) as { elements?: OsmElement[]; remark?: string };
      if (json.remark) console.warn(`Remark: ${json.remark}`);
      if (json.remark && /error/i.test(json.remark)) {
        last = json.remark;
        continue;
      }
      return json.elements ?? [];
    } catch (err) {
      last = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(`No Overpass server answered: ${last}`);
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

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
