// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newProject } from '../model/defaults';
import { childrenOf, cragOf, dedupe, deviceLocation, distanceM, lookInside, matchRoutes, namesRoute, pickFields, rankByName, recentPlaces, searchByName, searchNear } from './catalog';
import { parseChildren, parseNear, parseSearch } from './openbeta';
import { childrenQuery, nameQuery, nameRegex, nearQuery, parseOverpass, type OsmElement } from './osm';
import type { CatalogPlace } from './types';

/* A small OSM sample shaped like Overpass output: area Arco › area Massone › crag "Settore A" › routes. */
const ARCO: OsmElement = {
  type: 'relation',
  id: 1,
  center: { lat: 45.92, lon: 10.88 },
  tags: { climbing: 'area', name: 'Arco', type: 'site' },
  members: [{ type: 'relation', ref: 2 }],
};
const MASSONE: OsmElement = {
  type: 'relation',
  id: 2,
  center: { lat: 45.93, lon: 10.89 },
  tags: { climbing: 'area', name: 'Massone', type: 'site' },
  members: [{ type: 'relation', ref: 3 }],
};
const SECTOR: OsmElement = {
  type: 'relation',
  id: 3,
  center: { lat: 45.931, lon: 10.891 },
  tags: { climbing: 'crag', name: 'Settore A', type: 'site' },
  members: [
    { type: 'node', ref: 10 },
    { type: 'way', ref: 11 },
    { type: 'node', ref: 12 },
  ],
};
const ROUTE: OsmElement = {
  type: 'node',
  id: 10,
  lat: 45.9311,
  lon: 10.8912,
  tags: { climbing: 'route_bottom', name: 'Bimbaluna', 'climbing:grade:french': '7b+' },
};
const ROUTE_WAY: OsmElement = { type: 'way', id: 11, center: { lat: 45.9312, lon: 10.8913 }, tags: { climbing: 'route', name: 'Bimbaluna' } };
const PROBLEM: OsmElement = { type: 'node', id: 12, lat: 45.9313, lon: 10.8914, tags: { climbing: 'route_bottom', name: 'Sasso', 'climbing:grade:fb': '6C' } };

afterEach(() => vi.unstubAllGlobals());

describe('OSM queries', () => {
  it('turns typed text into a safe Overpass regex', () => {
    expect(nameRegex('  Bimba  luna ')).toBe('Bimba luna');
    expect(nameRegex('l"inferno\\ (sx)')).toBe('l.inferno. .sx.');
    expect(nameRegex('Ceüse')).toBe('Ceüse');
    const q = nameQuery('massone');
    expect(q).toContain('["name"~"massone",i]');
    expect(q).toContain('rel(bn.hits)');
    // Routes by name only around a known position: a worldwide route search is too heavy.
    expect(q).toContain('()->.routes;');
    expect(nameQuery('bimba', { lat: 45.9, lon: 10.9 })).toContain('(around:30000,45.90000,10.90000)->.routes;');
  });

  it('asks for members of relations and for the surroundings of nodes', () => {
    expect(childrenQuery({ id: 'relation/3' })).toContain('rel(3)->.c;');
    expect(childrenQuery({ id: 'node/9', lat: 45.1, lon: 10.2 })).toContain('around:250,45.10000,10.20000');
    expect(childrenQuery({ id: 'node/9' })).toBeNull();
    expect(nearQuery({ lat: 45.123456789, lon: 10 }, 15000)).toContain('around:15000,45.12346,10.00000');
  });
});

describe('OSM parsing', () => {
  it('links routes to sector, crag and area, and shows a route mapped twice once', () => {
    const places = parseOverpass([ROUTE, ROUTE_WAY, PROBLEM, SECTOR, MASSONE, ARCO], (el) => el.tags?.climbing?.startsWith('route') ?? false);
    expect(places.map((p) => p.name)).toEqual(['Bimbaluna', 'Sasso']);
    const [bimba, sasso] = places as [CatalogPlace, CatalogPlace];
    expect(bimba).toMatchObject({ source: 'osm', id: 'node/10', kind: 'route', grade: '7b+', lat: 45.9311, lon: 10.8912 });
    expect(bimba.parents.map((p) => `${p.kind}:${p.name}:${p.id}`)).toEqual([
      'crag:Settore A:relation/3',
      'area:Massone:relation/2',
      'area:Arco:relation/1',
    ]);
    expect(sasso).toMatchObject({ grade: '6C', boulder: true });
  });

  it('uses the centre of ways and relations and skips unnamed or non-climbing elements', () => {
    const places = parseOverpass([SECTOR, { type: 'node', id: 99, lat: 1, lon: 1, tags: { climbing: 'crag' } }, { type: 'node', id: 98, tags: { name: 'Bar' } }]);
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({ kind: 'crag', lat: 45.931, lon: 10.891, parents: [] });
  });

  it('appends the known parents of a drilled place after the ones found in the data', () => {
    const known = [{ source: 'osm' as const, id: 'relation/2', kind: 'area' as const, name: 'Massone' }];
    const [r] = parseOverpass([ROUTE], () => true, known);
    expect(r!.parents).toEqual(known);
  });
});

describe('OpenBeta parsing', () => {
  const area = {
    uuid: 'a-massone',
    area_name: 'Massone',
    pathTokens: ['Italy', 'Trentino', 'Arco', 'Massone'],
    ancestors: ['a-it', 'a-tn', 'a-arco', 'a-massone'],
    totalClimbs: 120,
    metadata: { lat: 45.93, lng: 10.89, leaf: false, isBoulder: false },
  };

  it('reads areas with their parents nearest first, without the country', () => {
    const [p] = parseSearch({ areas: [area, null] });
    expect(p).toMatchObject({ source: 'openbeta', id: 'a-massone', kind: 'area', routes: 120, lat: 45.93, lon: 10.89 });
    expect(p!.parents.map((x) => x.name)).toEqual(['Arco', 'Trentino']);
  });

  it('flattens the distance buckets of cragsNear without repeats', () => {
    const near = parseNear({ cragsNear: [{ crags: [area] }, { crags: [area, { ...area, uuid: 'b', area_name: 'Belvedere' }] }] });
    expect(near.map((p) => p.name)).toEqual(['Massone', 'Belvedere']);
  });

  it('lists sectors and climbs under the opened area, with the right grade scale', () => {
    const [parent] = parseSearch({ areas: [area] });
    const kids = parseChildren(
      {
        area: {
          children: [{ uuid: 's1', area_name: 'Settore A', metadata: { lat: 0, lng: 0, leaf: true } }],
          climbs: [
            { uuid: 'c1', name: 'Bimbaluna', grades: { french: '7b+', yds: '5.12c' }, type: { bouldering: false } },
            { uuid: 'c2', name: 'Sasso', grades: { font: '6C', vscale: 'V5' }, type: { bouldering: true } },
          ],
        },
      },
      parent!,
    );
    expect(kids.map((k) => `${k.kind}:${k.name}:${k.grade ?? ''}`)).toEqual(['crag:Settore A:', 'route:Bimbaluna:7b+', 'route:Sasso:6C']);
    expect(kids[0]!.lat).toBeUndefined(); // 0,0 means "no coordinates"
    expect(kids[1]!.parents.map((x) => x.name)).toEqual(['Massone', 'Arco', 'Trentino']);
  });
});

describe('picking a result', () => {
  const osm = (els: OsmElement[]) => parseOverpass(els, (el) => el.type === 'node');

  it('fills route, grade, sector, crag and area from an OSM route', () => {
    const [route] = osm([ROUTE, SECTOR, MASSONE, ARCO]);
    expect(pickFields(route!)).toEqual({
      name: 'Bimbaluna',
      grade: '7b+',
      sector: 'Settore A',
      crag: 'Massone',
      area: 'Arco',
      location: {
        refs: [
          { source: 'osm', id: 'node/10', kind: 'route', name: 'Bimbaluna' },
          { source: 'osm', id: 'relation/3', kind: 'crag', name: 'Settore A' },
          { source: 'osm', id: 'relation/2', kind: 'area', name: 'Massone' },
          { source: 'osm', id: 'relation/1', kind: 'area', name: 'Arco' },
        ],
        lat: 45.9311,
        lon: 10.8912,
        coordsFrom: 'catalog',
      },
    });
  });

  it('keeps the name when a crag is picked (the route is typed by hand)', () => {
    const massone = parseOverpass([MASSONE, ARCO], (el) => el.id === 2)[0]!;
    const f = pickFields(massone);
    expect(f.name).toBeUndefined();
    expect(f).toMatchObject({ crag: 'Massone', area: 'Arco' });
    expect(f.location.refs[0]).toMatchObject({ kind: 'area', name: 'Massone' });
  });

  it('drops the OpenBeta region when the path is deep enough', () => {
    const route: CatalogPlace = {
      source: 'openbeta',
      id: 'c1',
      kind: 'route',
      name: 'Bimbaluna',
      parents: ['Massone', 'Arco', 'Trentino'].map((name, i) => ({ source: 'openbeta' as const, id: `p${i}`, kind: 'area' as const, name })),
    };
    expect(pickFields(route)).toMatchObject({ crag: 'Massone', area: 'Arco' });
    expect(pickFields(route).sector).toBeUndefined();
    expect(pickFields(route).location.lat).toBeUndefined();
  });

  it('saves the phone position rounded to about a metre', () => {
    expect(deviceLocation({ lat: 45.123456789, lon: 10.987654321 })).toEqual({ refs: [], lat: 45.12346, lon: 10.98765, coordsFrom: 'device' });
  });

  it('offers the crags of linked projects, newest first, once each', () => {
    const [route] = osm([ROUTE, SECTOR, MASSONE, ARCO]);
    const a = newProject({ name: 'A', style: 'lead', location: pickFields(route!).location });
    const b = newProject({ name: 'B', style: 'lead', location: pickFields(route!).location });
    const c = newProject({ name: 'C', style: 'lead', location: deviceLocation({ lat: 1, lon: 1 }) });
    b.updatedAt = '2030-01-01T00:00:00.000Z';
    const recent = recentPlaces([a, b, c, newProject({ name: 'D', style: 'lead' })]);
    expect(recent).toHaveLength(1);
    expect(recent[0]).toMatchObject({ id: 'relation/3', name: 'Settore A', kind: 'crag' });
    expect(recent[0]!.parents.map((p) => p.name)).toEqual(['Massone', 'Arco']);
  });
});

describe('ranking', () => {
  const place = (name: string, extra: Partial<CatalogPlace> = {}): CatalogPlace => ({ source: 'osm', id: name, kind: 'crag', name, parents: [], ...extra });

  it('puts exact and prefix matches and places before routes, then the nearest', () => {
    const ranked = rankByName(
      [place('Il Massone basso'), place('Massone', { kind: 'route' }), place('Massone far', { lat: 46, lon: 11 }), place('Massone near', { lat: 45.93, lon: 10.89 }), place('massone')],
      'Massone',
      { lat: 45.93, lon: 10.89 },
    );
    expect(ranked.map((p) => `${p.name}${p.kind === 'route' ? '*' : ''}`)).toEqual(['massone', 'Massone near', 'Massone far', 'Il Massone basso', 'Massone*']);
  });

  it('merges the same crag found in both catalogs', () => {
    const a = place('Massone', { lat: 45.93, lon: 10.89 });
    const b = { ...a, source: 'openbeta' as const, id: 'uuid', lat: 45.931 };
    const far = { ...b, id: 'other', lat: 46.5 };
    expect(dedupe([a, b, far]).map((p) => p.id)).toEqual(['Massone', 'other']);
  });

  it('measures distances in metres', () => {
    expect(distanceM({ lat: 45, lon: 10 }, { lat: 45.01, lon: 10 })).toBeCloseTo(1112, -1);
  });
});

describe('network', () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  it('searches both catalogs, retries the second Overpass server and keeps results when one source fails', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls.push(url);
        if (url.includes('overpass-api.de')) return json({}, 429);
        if (url.includes('kumi')) return json({ elements: [ROUTE, SECTOR, MASSONE, ARCO] });
        throw new TypeError('Failed to fetch');
      }),
    );
    const res = await searchByName('bimba');
    // overpass-api.de busy, private.coffee unreachable, kumi answers.
    expect(calls.filter((u) => u.includes('overpass')).length).toBe(3);
    expect(res.failed).toEqual(['openbeta']);
    expect(res.reasons).toEqual({ openbeta: 'Failed to fetch' });
    // Parents whose name does not match are not results.
    expect(res.places.map((p) => p.name)).toEqual(['Bimbaluna']);
  });

  it('reports both sources as failed when offline', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    const res = await searchNear({ lat: 45.93, lon: 10.89 });
    expect(res).toEqual({ places: [], failed: ['osm', 'openbeta'], reasons: { osm: 'Failed to fetch', openbeta: 'Failed to fetch' } });
  });

  it('treats an Overpass timeout remark as a failure and tells why', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('overpass')
          ? json({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 26 seconds.' })
          : json({ data: { areas: [] } }),
      ),
    );
    const res = await searchByName('massone');
    expect(res.failed).toEqual(['osm']);
    expect(res.reasons.osm).toMatch(/^runtime error: Query timed out/);
  });

  it('opens an OpenBeta area through GraphQL', async () => {
    const fetch = vi.fn(async () => json({ data: { area: { children: [], climbs: [{ uuid: 'c', name: 'Via', grades: { french: '6a' } }] } } }));
    vi.stubGlobal('fetch', fetch);
    const kids = await childrenOf({ source: 'openbeta', id: 'a', kind: 'crag', name: 'Massone', parents: [] });
    expect(kids).toMatchObject([{ name: 'Via', grade: '6a', parents: [{ name: 'Massone' }] }]);
    const body = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.variables).toEqual({ uuid: 'a' });
  });

  it('without a static catalog opens an OSM crag on the live server', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ elements: [ROUTE] })));
    const crag: CatalogPlace = { source: 'osm', id: 'relation/3', kind: 'crag', name: 'Settore A', lat: 45.931, lon: 10.891, parents: [] };
    const { children, deeper } = await lookInside(crag);
    expect(children).toMatchObject([{ kind: 'route', parents: [{ name: 'Settore A' }] }]);
    expect(deeper).toEqual([]);
  });
});

describe('routes with the same name', () => {
  const diedro = (id: number, lat: number): OsmElement => ({ type: 'node', id, lat, lon: 7.3, tags: { climbing: 'route_bottom', name: 'Diedro' } });
  it('are kept when they are in different places, and shown once in the same one', () => {
    expect(parseOverpass([diedro(1, 45.4), diedro(2, 45.9)])).toHaveLength(2);
    expect(parseOverpass([diedro(1, 45.4), diedro(2, 45.40001)])).toHaveLength(1);
  });
});

describe('the routes of a linked crag, under the name field', () => {
  const route = (name: string): CatalogPlace => ({ source: 'osm', id: name, kind: 'route', name, parents: [] });
  const list = ['Atlantide', 'Fessura Kosterlitz', 'Kosterlitz', 'Éperon'].map(route);
  it('are all there before a letter is typed, then the ones that start with the text come first', () => {
    expect(matchRoutes(list, ' ')).toEqual(list);
    expect(matchRoutes(list, 'kost').map((r) => r.name)).toEqual(['Kosterlitz', 'Fessura Kosterlitz']);
    expect(matchRoutes(list, 'eper')).toHaveLength(1);
    expect(matchRoutes(list, 'zzz')).toEqual([]);
    // OSM often writes the curly apostrophe, a keyboard the straight one.
    expect(matchRoutes([route('L’eroe dei due mondi')], "l'eroe")).toHaveLength(1);
  });
  it('know the crag of a project from its link, also when a route is linked', () => {
    const crag = { source: 'osm' as const, id: 'node/7', kind: 'crag' as const, name: 'Sergent' };
    const ref = { source: 'osm' as const, id: 'node/20', kind: 'route' as const, name: 'Kosterlitz' };
    expect(cragOf({ refs: [ref, crag], lat: 45.4, lon: 7.3, coordsFrom: 'catalog' })).toEqual({ ...crag, parents: [], lat: 45.4, lon: 7.3 });
    expect(cragOf({ refs: [], lat: 45.4, lon: 7.3, coordsFrom: 'map' })).toBeNull();
    expect(cragOf(undefined)).toBeNull();
    expect(namesRoute('Kosterlitz (left start)', ref)).toBe(true);
    expect(namesRoute('Kosterl', ref)).toBe(false);
  });
});
