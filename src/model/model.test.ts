// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newProject } from './defaults';
import { migrate, parseProject, ProjectParseError } from './migrations';
import { compactMoves, getSequence, insertMove, limbPaths, moveForMarker, moveForNode, nextMove } from './sequence';
import { SCHEMA_VERSION, type Beta, type BetaNode, type Marker } from './types';

const meta = { name: '  Il Pesce  ', grade: '9b+', style: 'lead' as const, crag: ' ', sector: undefined };

describe('newProject', () => {
  it('creates a valid document with one active beta and three layers', () => {
    const p = newProject(meta);
    expect(parseProject(p)).toEqual(p);
    expect(p.schemaVersion).toBe(SCHEMA_VERSION);
    expect(p.betas).toHaveLength(1);
    expect(p.activeBetaId).toBe(p.betas[0]!.id);
    expect(p.betas[0]!.layers.map((l) => l.kind)).toEqual(['movement', 'tactics', 'crux']);
  });

  it('trims text and drops empty optional fields', () => {
    const p = newProject(meta);
    expect(p.meta).toEqual({ name: 'Il Pesce', grade: '9b+', style: 'lead' });
  });

  it('survives a JSON round trip', () => {
    const p = newProject(meta);
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});

describe('parseProject', () => {
  it('rejects non-objects and missing versions', () => {
    expect(() => parseProject(null)).toThrow(ProjectParseError);
    expect(() => parseProject([])).toThrow(ProjectParseError);
    expect(() => parseProject({ id: 'x' })).toThrow(/schema version/);
  });

  it('rejects documents from a newer app', () => {
    const p = { ...newProject(meta), schemaVersion: SCHEMA_VERSION + 1 };
    expect(() => parseProject(p)).toThrow(/newer version/);
  });

  it('rejects out-of-range coordinates', () => {
    const p = newProject(meta);
    p.betas[0]!.nodes.push(node({ pos: { x: 1.5, y: 0.2 } }));
    expect(() => parseProject(p)).toThrow(ProjectParseError);
  });

  it('rejects a dangling activeBetaId', () => {
    const p = { ...newProject(meta), activeBetaId: 'nope' };
    expect(() => parseProject(p)).toThrow(ProjectParseError);
  });
});

describe('migrate', () => {
  it('applies steps in order up to the target version', () => {
    const steps = {
      1: (d: Record<string, unknown>) => ({ ...d, schemaVersion: 2, a: 1 }),
      2: (d: Record<string, unknown>) => ({ ...d, schemaVersion: 3, b: (d.a as number) + 1 }),
    };
    expect(migrate({ schemaVersion: 1 }, steps, 3)).toEqual({ schemaVersion: 3, a: 1, b: 2 });
  });

  it('fails on a missing or wrong step', () => {
    expect(() => migrate({ schemaVersion: 1 }, {}, 2)).toThrow(/No migration/);
    expect(() => migrate({ schemaVersion: 1 }, { 1: (d) => d }, 2)).toThrow(/did not produce/);
  });
});

let t = 0;
function node(over: Partial<BetaNode> = {}): BetaNode {
  t += 1;
  return {
    id: `n${t}`,
    limb: 'LH',
    hold: 'generic',
    pos: { x: 0.5, y: 0.5 },
    move: 1,
    createdAt: new Date(2026, 0, 1, 0, 0, t).toISOString(),
    ...over,
  };
}
function clip(afterMove?: number): Marker {
  t += 1;
  return {
    id: `m${t}`,
    layer: 'tactics',
    kind: 'clip',
    pos: { x: 0.1, y: 0.1 },
    afterMove,
    createdAt: new Date(2026, 0, 1, 0, 0, t).toISOString(),
  };
}
function beta(nodes: BetaNode[], markers: Marker[] = []): Beta {
  return { id: 'b', name: 'b', layers: [], nodes, markers, numbering: 'auto' };
}

describe('sequence', () => {
  it('orders moves and interleaves tactical markers after their move', () => {
    const b = beta(
      [node({ move: 2, limb: 'RH' }), node({ move: 1 }), node({ move: 2, limb: 'LF' }), node({ move: 3 })],
      [clip(2), clip(undefined), clip(9)],
    );
    const shape = getSequence(b).map((s) => (s.kind === 'move' ? `M${s.move}:${s.nodes.length}` : `T${s.marker.afterMove ?? 0}`));
    expect(shape).toEqual(['T0', 'M1:1', 'M2:2', 'T2', 'M3:1', 'T9']);
  });

  it('computes the next move number', () => {
    expect(nextMove(beta([]))).toBe(1);
    const b = beta([node({ move: 1 }), node({ move: 4 })]);
    expect(nextMove(b)).toBe(5);
    // The other hand joining a matched hold counts as a move.
    expect(nextMove(beta([node({ move: 1, match: 6 })]))).toBe(7);
  });

  it('numbers a new node by its height when it is added below where its limb already is', () => {
    const at = (x: number, y: number) => ({ x, y });
    // Hands climbing: LH 1 (0.8), RH 2 (0.7), LH 3 (0.5), RH 4 (0.4), LH 5 (0.2); one left foot at 2.
    const b = beta([
      node({ move: 1, limb: 'LH', pos: at(0.3, 0.8) }),
      node({ move: 2, limb: 'RH', pos: at(0.6, 0.7) }),
      node({ move: 2, limb: 'LF', pos: at(0.3, 0.95) }),
      node({ move: 3, limb: 'LH', pos: at(0.3, 0.5) }),
      node({ move: 4, limb: 'RH', pos: at(0.6, 0.4) }),
      node({ move: 5, limb: 'LH', pos: at(0.3, 0.2) }),
    ]);
    // Drawing on in order: higher than the limb's last stop (or about as high) opens the next move.
    expect(moveForNode(b, 'LH', 0.1, 0.03)).toEqual({ move: 6, insert: false });
    expect(moveForNode(b, 'LH', 0.22, 0.03)).toEqual({ move: 6, insert: false });
    // A left hand forgotten between LH 3 (0.5) and LH 5 (0.2): a new move between them.
    const mid = moveForNode(b, 'LH', 0.3, 0.03);
    expect(mid.insert).toBe(true);
    expect(mid.move).toBeGreaterThan(3);
    expect(mid.move).toBeLessThanOrEqual(5);
    // Under the limb's first stop: just before it.
    expect(moveForNode(b, 'LH', 0.9, 0.03)).toEqual({ move: 1, insert: true });
    // The right foot has no stops yet: it follows the left foot. Higher than it: the next move.
    expect(moveForNode(b, 'RF', 0.6, 0.03)).toEqual({ move: 6, insert: false });
    // An empty beta starts at 1.
    expect(moveForNode(beta([]), 'RF', 0.6, 0.03)).toEqual({ move: 1, insert: false });
  });

  it('numbers a new marker by its height', () => {
    const at = (y: number) => ({ x: 0.5, y });
    const b = beta([
      node({ move: 1, limb: 'LH', pos: at(0.8) }),
      node({ move: 2, limb: 'RH', pos: at(0.7) }),
      node({ move: 3, limb: 'LH', pos: at(0.5) }),
      node({ move: 3, limb: 'LF', pos: at(0.6) }),
      node({ move: 4, limb: 'RH', pos: at(0.4) }),
      node({ move: 5, limb: 'LH', pos: at(0.2) }),
    ]);
    // At the top, or where the climber is now (down to the last foot): after the last move.
    expect(moveForMarker(b, 0.05, 0.03)).toBe(5);
    expect(moveForMarker(b, 0.62, 0.03)).toBe(5);
    // Lower than the climber now: at a hold, that hold's move; between two hands, the lower one.
    expect(moveForMarker(b, 0.8, 0.03)).toBe(1);
    expect(moveForMarker(b, 0.75, 0.03)).toBe(1);
    expect(moveForMarker(b, 0.66, 0.03)).toBe(2);
    // Under every hand: before the first move.
    expect(moveForMarker(b, 0.95, 0.03)).toBe(0);
    expect(moveForMarker(beta([]), 0.5, 0.03)).toBe(0);
  });

  it('makes room for a move in the middle', () => {
    const b = beta(
      [node({ move: 1 }), node({ move: 2, limb: 'RH', match: 3 }), node({ move: 4 })],
      [clip(1), clip(2), { ...clip(), layer: 'crux', kind: 'fall', move: 4 } as Marker],
    );
    const next = insertMove(b, 2);
    expect(next.nodes.map((n) => [n.move, n.match])).toEqual([
      [1, undefined],
      [3, 4],
      [5, undefined],
    ]);
    expect(next.markers.map((m) => (m.layer === 'tactics' ? m.afterMove : m.move))).toEqual([1, 3, 5]);
    // A free number: nothing moves.
    expect(insertMove(b, 9)).toBe(b);
  });

  it('puts a matched hold in both moves and both hands\' paths', () => {
    const b = beta([node({ move: 1, limb: 'RH' }), node({ move: 2, match: 3 }), node({ move: 4, limb: 'RH' })]);
    const shape = getSequence(b).map((s) => (s.kind === 'move' ? `M${s.move}:${s.nodes.length}` : 'T'));
    expect(shape).toEqual(['M1:1', 'M2:1', 'M3:1', 'M4:1']);
    const paths = limbPaths(b);
    expect(paths.LH).toHaveLength(1);
    expect(paths.RH.map((n) => n.move)).toEqual([1, 2, 4]);
    // Compacting keeps the match in step with the moves.
    const gap = compactMoves(beta([node({ move: 2, match: 5 }), node({ move: 7, limb: 'RH' })]));
    expect(gap.nodes.map((n) => [n.move, n.match])).toEqual([
      [1, 2],
      [3, undefined],
    ]);
  });

  it('builds per-limb paths in move order', () => {
    const b = beta([node({ move: 3 }), node({ move: 1 }), node({ move: 2, limb: 'RF' })]);
    const paths = limbPaths(b);
    expect(paths.LH.map((n) => n.move)).toEqual([1, 3]);
    expect(paths.RF).toHaveLength(1);
    expect(paths.RH).toHaveLength(0);
  });

  it('compacts move gaps and keeps markers attached', () => {
    const b = compactMoves(beta([node({ move: 2 }), node({ move: 5 })], [clip(5)]));
    expect(b.nodes.map((n) => n.move)).toEqual([1, 2]);
    expect((b.markers[0] as { afterMove?: number }).afterMove).toBe(2);
  });
});

describe('migration v1 → v2', () => {
  it('turns removed multi-pitch projects into lead and keeps the rest', () => {
    const v2 = newProject({ name: 'Via lunga', style: 'lead' });
    const v1 = { ...JSON.parse(JSON.stringify(v2)), schemaVersion: 1, meta: { name: 'Via lunga', style: 'multipitch' } };
    expect(parseProject(v1)).toEqual(v2);
    const boulder = { ...v1, meta: { name: 'Via lunga', style: 'boulder' } };
    expect(parseProject(boulder).meta.style).toBe('boulder');
  });
});

describe('migration v3 → v4', () => {
  it('only bumps the version: the area tag is optional', () => {
    const v4 = newProject({ name: 'Bimbaluna', style: 'lead', grade: '7b+', crag: 'Massone' });
    const v3 = { ...JSON.parse(JSON.stringify(v4)), schemaVersion: 3 };
    expect(parseProject(v3)).toEqual(v4);
    const tagged = newProject({ name: 'X', style: 'boulder', area: ' Arco ', crag: 'Massone' });
    expect(tagged.meta).toEqual({ name: 'X', style: 'boulder', area: 'Arco', crag: 'Massone' });
    expect(parseProject(JSON.parse(JSON.stringify(tagged))).meta.area).toBe('Arco');
  });
});

describe('migration v5 → v6', () => {
  it('turns on the sides of the route for existing blueprints', () => {
    const v6 = newProject({ name: 'Bimbaluna', style: 'lead', grade: '7b+', crag: 'Massone' });
    expect(v6.background.blueprint.sides).toBe(true);
    const v5 = JSON.parse(JSON.stringify(v6));
    v5.schemaVersion = 5;
    delete v5.background.blueprint.sides;
    expect(parseProject(v5)).toEqual(v6);
    const off = { ...v6, background: { ...v6.background, blueprint: { ...v6.background.blueprint, sides: false } } };
    expect(parseProject(JSON.parse(JSON.stringify(off))).background.blueprint.sides).toBe(false);
  });
});

describe('migration v4 → v5', () => {
  it('keeps every node and hold type as it is and accepts the new hold types', () => {
    const v5 = newProject({ name: 'Bimbaluna', style: 'lead', grade: '7b+', crag: 'Massone' });
    v5.betas[0]!.nodes.push({ id: 'n', limb: 'LH', hold: 'pocket', pos: { x: 0.5, y: 0.5 }, move: 1, createdAt: '1' });
    const v4 = { ...JSON.parse(JSON.stringify(v5)), schemaVersion: 4 };
    expect(parseProject(v4)).toEqual(v5);
    for (const hold of ['jug', 'two-finger-pocket', 'three-finger-pocket'] as const) {
      const p = { ...v5, betas: [{ ...v5.betas[0]!, nodes: [{ ...v5.betas[0]!.nodes[0]!, hold }] }] };
      expect(parseProject(p).betas[0]!.nodes[0]!.hold).toBe(hold);
    }
  });
});

describe('migration v6 → v7', () => {
  it('only bumps the version and keeps a catalog location through a round trip', () => {
    const v7 = newProject({ name: 'Bimbaluna', style: 'lead', grade: '7b+', crag: 'Massone' });
    const v6 = { ...JSON.parse(JSON.stringify(v7)), schemaVersion: 6 };
    expect(parseProject(v6)).toEqual(v7);

    const linked = newProject({
      name: 'Bimbaluna',
      style: 'lead',
      crag: 'Massone',
      location: {
        refs: [
          { source: 'osm', id: 'node/1', kind: 'route', name: 'Bimbaluna' },
          { source: 'osm', id: 'relation/2', kind: 'crag', name: 'Massone' },
        ],
        lat: 45.93,
        lon: 10.88,
        coordsFrom: 'catalog',
      },
    });
    expect(parseProject(JSON.parse(JSON.stringify(linked))).meta.location).toEqual(linked.meta.location);
    // An empty location (nothing picked, no position) is not stored.
    expect(newProject({ name: 'X', style: 'lead', location: { refs: [] } }).meta.location).toBeUndefined();
    // Out-of-range coordinates are refused.
    const bad = JSON.parse(JSON.stringify(linked));
    bad.meta.location.lat = 123;
    expect(() => parseProject(bad)).toThrow();
  });
});

describe('migration v7 → v8', () => {
  it('only bumps the version and keeps the new holds and a match through a round trip', () => {
    const v9 = newProject({ name: 'Bimbaluna', style: 'lead' });
    const v7 = { ...JSON.parse(JSON.stringify(v9)), schemaVersion: 7 };
    expect(parseProject(v7)).toEqual(v9);
    const b = v9.betas[0]!;
    const nodes = (['microcrimp', 'knob', 'gaston', 'crack'] as const).map((hold, i) => ({
      id: `n${i}`,
      limb: 'LH' as const,
      hold,
      pos: { x: 0.5, y: 0.5 },
      move: i + 1,
      ...(i === 0 ? { match: 5 } : {}),
      createdAt: '2026-12-13T10:00:00.000Z',
    }));
    const p = { ...v9, betas: [{ ...b, nodes }] };
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});

describe('migration v10 → v11', () => {
  it('only bumps the version, then keeps a cover and voice notes through a round trip', () => {
    const v11 = newProject({ name: 'Bimbaluna', style: 'lead' });
    const v10 = { ...JSON.parse(JSON.stringify(v11)), schemaVersion: 10 };
    expect(parseProject(v10)).toEqual(v11);

    const voice = { id: 'v1', audioId: 'a1', durationMs: 4200, createdAt: v11.createdAt };
    const withMedia = {
      ...v11,
      meta: { ...v11.meta, cover: { kind: 'emoji' as const, emoji: '🧗' } },
      sessions: [{ id: 's1', day: '2026-12-13', startedAt: v11.createdAt, voiceNotes: [voice], attempts: [] }],
    };
    const back = parseProject(JSON.parse(JSON.stringify(withMedia)));
    expect(back.meta.cover).toEqual({ kind: 'emoji', emoji: '🧗' });
    expect(back.sessions[0]!.voiceNotes).toEqual([voice]);
    const photo = { ...v11, meta: { ...v11.meta, cover: { kind: 'photo', imageId: 'i1', width: 600, height: 800 } } };
    expect(parseProject(photo).meta.cover).toEqual(photo.meta.cover);
    expect(() => parseProject({ ...v11, meta: { ...v11.meta, cover: { kind: 'emoji', emoji: '' } } })).toThrow();
  });
});

describe('migration v9 → v10', () => {
  it('only bumps the version, then accepts the anchor marker', () => {
    const v10 = newProject({ name: 'Bimbaluna', style: 'lead' });
    const v9 = { ...JSON.parse(JSON.stringify(v10)), schemaVersion: 9 };
    expect(parseProject(v9)).toEqual(v10);

    const anchor: Marker = { id: 'm1', layer: 'tactics', kind: 'anchor', pos: { x: 0.5, y: 0.05 }, afterMove: 12, createdAt: v10.createdAt };
    const withAnchor = { ...v10, betas: [{ ...v10.betas[0]!, markers: [anchor] }] };
    expect(parseProject(JSON.parse(JSON.stringify(withAnchor))).betas[0]!.markers[0]).toEqual(anchor);
  });
});

describe('migration v8 → v9', () => {
  it('only bumps the version, then accepts the crux marker and per-route colours', () => {
    const v9 = newProject({ name: 'Bimbaluna', style: 'lead' });
    const v8 = { ...JSON.parse(JSON.stringify(v9)), schemaVersion: 8 };
    expect(parseProject(v8)).toEqual(v9);

    const crux: Marker = { id: 'm1', layer: 'crux', kind: 'crux', pos: { x: 0.5, y: 0.5 }, move: 3, createdAt: v9.createdAt };
    const withCrux = { ...v9, betas: [{ ...v9.betas[0]!, markers: [crux] }], limbColors: { left: 'green', right: 'pink' } };
    const parsed = parseProject(JSON.parse(JSON.stringify(withCrux)));
    expect(parsed.betas[0]!.markers[0]).toEqual(crux);
    expect(parsed.limbColors).toEqual({ left: 'green', right: 'pink' });

    // The two sides can never share a colour, and only palette colours are accepted.
    expect(() => parseProject({ ...withCrux, limbColors: { left: 'red', right: 'red' } })).toThrow();
    expect(() => parseProject({ ...withCrux, limbColors: { left: '#ff0000', right: 'red' } })).toThrow();
  });
});

describe('migration v11 → v12', () => {
  it('only bumps the version, then accepts a rock on the blueprint', () => {
    const v12 = newProject({ name: 'Bimbaluna', style: 'lead' });
    const v11 = { ...JSON.parse(JSON.stringify(v12)), schemaVersion: 11 };
    expect(parseProject(v11)).toEqual(v12);
    expect(v12.background.blueprint.rock).toBeUndefined();

    const granite = { ...v12, background: { ...v12.background, blueprint: { ...v12.background.blueprint, rock: 'granite' } } };
    expect(parseProject(JSON.parse(JSON.stringify(granite))).background.blueprint.rock).toBe('granite');
    const basalt = { ...v12, background: { ...v12.background, blueprint: { ...v12.background.blueprint, rock: 'basalt' } } };
    expect(() => parseProject(basalt)).toThrow();
  });
});

describe('migration v12 → v13', () => {
  it('only bumps the version, then accepts the conglomerate rock', () => {
    const v13 = newProject({ name: 'Bimbaluna', style: 'lead' });
    const v12 = { ...JSON.parse(JSON.stringify(v13)), schemaVersion: 12 };
    expect(parseProject(v12)).toEqual(v13);
    const rock = { ...v13, background: { ...v13.background, blueprint: { ...v13.background.blueprint, rock: 'conglomerate' } } };
    expect(parseProject(JSON.parse(JSON.stringify(rock))).background.blueprint.rock).toBe('conglomerate');
  });
});

describe('migration v13 → v14', () => {
  it('only bumps the version, then accepts the jams as hold types', () => {
    const v14 = newProject({ name: 'Cobra Crack', style: 'lead' });
    const v13 = { ...JSON.parse(JSON.stringify(v14)), schemaVersion: 13 };
    expect(parseProject(v13)).toEqual(v14);
    const nodes = ([
      ['LH', 'finger-jam'],
      ['RH', 'fist-jam'],
      ['LF', 'foot-jam'],
      ['RF', 'knee-bar'],
    ] as const).map(([limb, hold], i) => ({ id: `n${i}`, limb, hold, pos: { x: 0.5, y: 0.5 }, move: i + 1, createdAt: v14.createdAt }));
    const p = { ...v14, betas: [{ ...v14.betas[0]!, nodes }] };
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const bad = { ...p, betas: [{ ...p.betas[0]!, nodes: [{ ...nodes[0]!, hold: 'arm-bar' }] }] };
    expect(() => parseProject(bad)).toThrow();
  });
});

describe('migration v15 → v16', () => {
  it('only bumps the version, then keeps a foot swap', () => {
    const v16 = newProject({ name: 'Dulfer', style: 'lead' });
    const v15 = { ...JSON.parse(JSON.stringify(v16)), schemaVersion: 15 };
    expect(parseProject(v15)).toEqual(v16);
    const swap: BetaNode = { id: 'f', limb: 'LF', hold: 'smear', pos: { x: 0.5, y: 0.9 }, move: 2, match: 4, createdAt: v16.createdAt };
    const p = { ...v16, betas: [{ ...v16.betas[0]!, nodes: [swap] }] };
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});

describe('migration v14 → v15', () => {
  it('only bumps the version, then accepts a crag placed on the map', () => {
    const v15 = newProject({ name: 'Spigolo', style: 'lead' });
    const v14 = { ...JSON.parse(JSON.stringify(v15)), schemaVersion: 14 };
    expect(parseProject(v14)).toEqual(v15);
    const pinned = { ...v15, meta: { ...v15.meta, location: { refs: [], lat: 45.93, lon: 10.89, coordsFrom: 'map' } } };
    expect(parseProject(JSON.parse(JSON.stringify(pinned))).meta.location?.coordsFrom).toBe('map');
    const bad = { ...pinned, meta: { ...pinned.meta, location: { ...pinned.meta.location, coordsFrom: 'guess' } } };
    expect(() => parseProject(bad)).toThrow();
  });
});
