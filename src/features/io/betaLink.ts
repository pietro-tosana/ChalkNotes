// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { newBeta } from '../../model/defaults';
import { activeBeta, getLayer } from '../../model/edit';
import { newId } from '../../model/id';
import { parseProject } from '../../model/migrations';
import { LIMB_PALETTE, ROCK_KINDS, type CatalogRef, type HoldType, type Limb, type Marker, type Project, type RockKind } from '../../model/types';

/**
 * A beta that travels inside its own link (Phase 4, no server): `<app>#/b/<format><data>`, where
 * data = base64url(deflate(short JSON)). The part after `#` is never sent to a server.
 *
 * What goes in: name, grade, style, place, the sheet, and the holds, markers and notes of the
 * visible layers, like the shared image. What never does: diary, sessions and attempts, photos,
 * voice notes, hidden layers, the phone's position, project and node IDs.
 *
 * The short JSON is a format of its own, so links stay a few hundred characters and old ones keep
 * opening: the code lists below only grow at the end, and a new field is optional. Anything else
 * is a new `FORMAT`. It describes a document of schema `DOC_VERSION`; reading one goes through
 * parseProject() (migrations and zod) like everything that comes from outside.
 */
const FORMAT = '1';
const DOC_VERSION = 17;

const LIMBS: readonly Limb[] = ['LH', 'RH', 'LF', 'RF'];
/** Position = code in the link: append only, never reorder. */
export const HOLD_CODES: readonly HoldType[] = [
  'generic',
  'jug',
  'crimp',
  'microcrimp',
  'sloper',
  'pinch',
  'knob',
  'pocket',
  'two-finger-pocket',
  'three-finger-pocket',
  'sidepull',
  'gaston',
  'undercling',
  'crack',
  'finger-jam',
  'fist-jam',
  'smear',
  'heel-hook',
  'toe-hook',
  'foot-jam',
  'knee-bar',
];
/** Append only. */
export const MARKER_CODES: readonly Marker['kind'][] = ['clip', 'rest', 'breath', 'anchor', 'fall', 'crux', 'note'];
const TACTICS: readonly Marker['kind'][] = ['clip', 'rest', 'breath', 'anchor'];
const PATTERNS = ['grid', 'dots', 'blank'] as const;
const SOURCES = ['osm', 'openbeta'] as const;
const KINDS = ['area', 'crag', 'route'] as const;

/** Positions are in thousandths of the sheet's width, on both axes. */
const UNIT = 1000;
/** A link is typed by anyone: never inflate more than this (a real beta is a few KB). */
const MAX_BYTES = 512 * 1024;
const MAX_PAYLOAD = 200_000;

export type BetaLinkProblem = 'invalid' | 'newer' | 'unsupported';

export class BetaLinkError extends Error {
  constructor(
    /** 'invalid': cut or damaged. 'newer': made by a newer app. 'unsupported': this browser is too old. */
    readonly problem: BetaLinkProblem,
    options?: ErrorOptions,
  ) {
    super(`Beta link: ${problem}`, options);
    this.name = 'BetaLinkError';
  }
}

const text = (max: number) => z.string().max(max);
const int = z.number().int();
const move = int.min(0).max(999);
const coord = int.min(0).max(100_000);
const packedSchema = z.object({
  n: text(200).min(1),
  g: text(40).optional(),
  /** 1 = lead, missing = boulder. */
  s: z.literal(1).optional(),
  /** area, crag, sector. */
  a: text(200).optional(),
  c: text(200).optional(),
  t: text(200).optional(),
  e: text(32).optional(),
  /** Catalog records: source, id, kind, name (a number = the same text as name, area, crag, sector). */
  r: z.array(z.tuple([int, text(100), int, z.union([text(200), int])])).max(12).optional(),
  l: z.tuple([z.number(), z.number()]).optional(),
  /** Sheet: width / height, cell size, pattern, sides, rock (its place in ROCK_KINDS + 1). */
  b: z.tuple([z.number().min(0.02).max(50), z.number().min(0.002).max(1), int, int, int]),
  /** The author draws on a photo, which is not in the link. */
  p: z.literal(1).optional(),
  k: z.tuple([z.string(), z.string()]).optional(),
  m: z.literal(1).optional(),
  /** Holds: limb + 4 × hold, x, y, move, match (0 = none), note. */
  h: z.array(z.tuple([int.min(0), coord, coord, move]).rest(z.union([move, text(2000)]))).max(1000),
  /** Markers: kind, x, y, move (0 = none), note. */
  q: z.array(z.tuple([int.min(0), coord, coord, move]).rest(text(2000))).max(1000).optional(),
});
type Packed = z.infer<typeof packedSchema>;

/** Something to show: at least one hold or marker on a visible layer. */
export function canShareBeta(p: Project): boolean {
  const b = activeBeta(p);
  return (b.nodes.length > 0 && getLayer(b, 'movement').visible) || b.markers.some((m) => getLayer(b, m.layer).visible);
}

function pack(p: Project): Packed {
  const beta = activeBeta(p);
  const { background: bg } = p;
  // The names have no limit in the form, but they do in a link.
  const cut = (v: string | undefined, max = 200) => v?.slice(0, max);
  const { meta: m } = p;
  const meta = { ...m, name: cut(m.name)!, grade: cut(m.grade, 40), area: cut(m.area), crag: cut(m.crag), sector: cut(m.sector) };
  const x = (v: number) => Math.round(v * UNIT);
  const y = (v: number) => Math.round((v * UNIT) / bg.aspectRatio);
  const names = [meta.name, meta.area, meta.crag, meta.sector];
  const loc = meta.location;
  // Only a place of the catalogs: the phone's own position or a pin could be the climber's home.
  const catalogCoords = loc && loc.refs.length > 0 && (loc.coordsFrom ?? 'catalog') === 'catalog' && loc.lat !== undefined && loc.lon !== undefined;
  const nodes = getLayer(beta, 'movement').visible ? beta.nodes : [];
  const markers = beta.markers.filter((m) => getLayer(beta, m.layer).visible);
  return {
    n: meta.name,
    ...(meta.grade ? { g: meta.grade } : {}),
    ...(meta.style === 'lead' ? { s: 1 as const } : {}),
    ...(meta.area ? { a: meta.area } : {}),
    ...(meta.crag ? { c: meta.crag } : {}),
    ...(meta.sector ? { t: meta.sector } : {}),
    ...(meta.cover?.kind === 'emoji' ? { e: meta.cover.emoji } : {}),
    ...(loc?.refs.length
      ? {
          r: loc.refs.slice(0, 12).map((ref): [number, string, number, string | number] => {
            const same = names.indexOf(ref.name);
            return [SOURCES.indexOf(ref.source), ref.id, KINDS.indexOf(ref.kind), same >= 0 ? same : cut(ref.name)!];
          }),
        }
      : {}),
    ...(catalogCoords ? { l: [round5(loc.lat!), round5(loc.lon!)] as [number, number] } : {}),
    b: [
      bg.aspectRatio,
      bg.blueprint.cellSize,
      PATTERNS.indexOf(bg.blueprint.pattern),
      bg.blueprint.sides ? 1 : 0,
      bg.blueprint.rock ? ROCK_KINDS.indexOf(bg.blueprint.rock) + 1 : 0,
    ],
    ...(bg.mode === 'photo' ? { p: 1 as const } : {}),
    ...(p.limbColors ? { k: [p.limbColors.left, p.limbColors.right] as [string, string] } : {}),
    ...(beta.numbering === 'manual' ? { m: 1 as const } : {}),
    h: nodes.map((n) => {
      const base: [number, number, number, number] = [LIMBS.indexOf(n.limb) + 4 * HOLD_CODES.indexOf(n.hold), x(n.pos.x), y(n.pos.y), n.move];
      return n.note ? [...base, n.match ?? 0, n.note] : n.match !== undefined ? [...base, n.match] : base;
    }),
    ...(markers.length
      ? {
          q: markers.map((m) => {
            const at = (m.layer === 'tactics' ? m.afterMove : m.move) ?? 0;
            const base: [number, number, number, number] = [MARKER_CODES.indexOf(m.kind), x(m.pos.x), y(m.pos.y), at];
            return m.note ? [...base, m.note] : base;
          }),
        }
      : {}),
  };
}

export interface SharedBeta {
  /** A new project (its own IDs, empty diary), not stored yet. */
  project: Project;
  /** The author's wall is a photo: the link shows the beta on the drawn sheet instead. */
  photoLeftOut: boolean;
}

function unpack(d: Packed, now: Date): SharedBeta {
  const [ratio, cellSize, pattern, sides, rock] = d.b;
  const pick = <T,>(list: readonly T[], code: number): T => {
    const v = list[code];
    if (v === undefined) throw new BetaLinkError('newer');
    return v;
  };
  const unit = (v: number) => Math.min(1, Math.max(0, v));
  const pos = (x: number, y: number) => ({ x: unit(x / UNIT), y: unit((y / UNIT) * ratio) });
  // The sequence sorts the holds of a move by creation: keep the order they are listed in.
  let tick = 0;
  const stamp = () => new Date(now.getTime() + tick++).toISOString();
  const names = [d.n, d.a, d.c, d.t];
  const refs = d.r?.map(([source, id, kind, name]): CatalogRef => ({
    source: pick(SOURCES, source),
    id,
    kind: pick(KINDS, kind),
    name: typeof name === 'number' ? (names[name] ?? '') : name,
  }));
  const beta = newBeta();
  const at = now.toISOString();
  const raw = {
    schemaVersion: DOC_VERSION,
    id: newId(),
    createdAt: at,
    updatedAt: at,
    meta: {
      name: d.n,
      style: d.s ? 'lead' : 'boulder',
      ...(d.g ? { grade: d.g } : {}),
      ...(d.a ? { area: d.a } : {}),
      ...(d.c ? { crag: d.c } : {}),
      ...(d.t ? { sector: d.t } : {}),
      ...(refs?.length ? { location: { refs, ...(d.l ? { lat: d.l[0], lon: d.l[1], coordsFrom: 'catalog' } : {}) } } : {}),
      ...(d.e ? { cover: { kind: 'emoji', emoji: d.e } } : {}),
    },
    background: {
      mode: 'blueprint',
      aspectRatio: ratio,
      blueprint: { pattern: pick(PATTERNS, pattern), cellSize, sides: sides === 1, ...(rock ? { rock: pick<RockKind>(ROCK_KINDS, rock - 1) } : {}) },
    },
    betas: [
      {
        id: beta.id,
        name: beta.name,
        layers: beta.layers,
        nodes: d.h.map(([code, x, y, m, ...rest]) => {
          const [match, note] = rest;
          return {
            id: newId(),
            limb: LIMBS[code % 4],
            hold: pick(HOLD_CODES, Math.floor(code / 4)),
            pos: pos(x, y),
            move: Math.max(1, m),
            ...(typeof match === 'number' && match > m ? { match } : {}),
            ...(typeof note === 'string' && note ? { note } : {}),
            createdAt: stamp(),
          };
        }),
        markers: (d.q ?? []).map(([code, x, y, m, note]) => {
          const kind = pick(MARKER_CODES, code);
          const tactics = TACTICS.includes(kind);
          return {
            id: newId(),
            layer: tactics ? 'tactics' : 'crux',
            kind,
            pos: pos(x, y),
            ...(m ? (tactics ? { afterMove: m } : { move: m }) : {}),
            ...(note ? { note } : {}),
            createdAt: stamp(),
          };
        }),
        numbering: d.m ? 'manual' : 'auto',
      },
    ],
    activeBetaId: beta.id,
    sessions: [],
    ...(d.k && d.k[0] !== d.k[1] && d.k.every((c) => (LIMB_PALETTE as readonly string[]).includes(c)) ? { limbColors: { left: d.k[0], right: d.k[1] } } : {}),
  };
  return { project: parseProject(raw), photoLeftOut: d.p === 1 };
}

/** The part of the link after `#/b/`. */
export async function encodeBeta(p: Project): Promise<string> {
  if (typeof CompressionStream === 'undefined') throw new BetaLinkError('unsupported');
  const bytes = new TextEncoder().encode(JSON.stringify(pack(p)));
  const packed = await readAll(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')), Infinity);
  return FORMAT + toBase64Url(packed);
}

export async function decodeBeta(payload: string, now = new Date()): Promise<SharedBeta> {
  if (payload[0] !== FORMAT) throw new BetaLinkError(/^[2-9]/.test(payload) ? 'newer' : 'invalid');
  if (payload.length > MAX_PAYLOAD) throw new BetaLinkError('invalid');
  if (typeof DecompressionStream === 'undefined') throw new BetaLinkError('unsupported');
  try {
    const bytes = fromBase64Url(payload.slice(1));
    const inflated = await readAll(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')), MAX_BYTES);
    return unpack(packedSchema.parse(JSON.parse(new TextDecoder().decode(inflated))), now);
  } catch (err) {
    throw err instanceof BetaLinkError ? err : new BetaLinkError('invalid', { cause: err });
  }
}

const ROUTE = '#/b/';

/** The full link, on the site this app was opened from (the beta, the preview or a self-hosted copy). */
export function betaUrl(payload: string, here: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  return `${here.origin}${here.pathname}${ROUTE}${payload}`;
}

/** Finds a beta link in pasted text (the link alone or the whole message around it). */
export function findBetaPayload(textWithLink: string): string | null {
  return /#\/b\/([\w-]+)/.exec(textWithLink)?.[1] ?? null;
}

const round5 = (v: number) => Math.round(v * 1e5) / 1e5;

async function readAll(stream: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      void reader.cancel().catch(() => {});
      throw new BetaLinkError('invalid');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
