// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { FILE_FORMAT, LIMB_PALETTE, ROCK_KINDS, SCHEMA_VERSION, type ChalkNotesFile, type Project } from './types';

/**
 * Runtime mirror of types.ts, used on every document that comes from outside the
 * running code (IndexedDB, imported files). The `satisfies` checks at the bottom
 * keep it in sync with the TypeScript types at compile time.
 */

const unit = z.number().min(0).max(1);
const nPoint = z.object({ x: unit, y: unit });
const isoDate = z.string().min(1);
const id = z.string().min(1);
const optText = z.string().optional();

export const projectMetaSchema = z.object({
  name: z.string().trim().min(1),
  grade: optText,
  style: z.enum(['boulder', 'lead']),
  area: optText,
  crag: optText,
  sector: optText,
  location: z
    .object({
      refs: z.array(
        z.object({
          source: z.enum(['osm', 'openbeta']),
          id,
          kind: z.enum(['area', 'crag', 'route']),
          name: z.string(),
        }),
      ),
      lat: z.number().min(-90).max(90).optional(),
      lon: z.number().min(-180).max(180).optional(),
      coordsFrom: z.enum(['catalog', 'device', 'map']).optional(),
    })
    .optional(),
  cover: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('photo'), imageId: id, width: z.number().int().positive(), height: z.number().int().positive() }),
      z.object({ kind: z.literal('emoji'), emoji: z.string().min(1).max(32) }),
    ])
    .optional(),
});

const backgroundSchema = z.object({
  mode: z.enum(['photo', 'blueprint']),
  aspectRatio: z.number().positive(),
  photo: z
    .object({
      imageId: id,
      width: z.number().int().positive(),
      height: z.number().int().positive(),
      adjust: z.object({
        grayscale: z.boolean(),
        contrast: z.number().min(-100).max(100),
        brightness: z.number().min(-1).max(1),
      }),
    })
    .optional(),
  blueprint: z.object({
    pattern: z.enum(['grid', 'dots', 'blank']),
    cellSize: z.number().positive().max(1),
    sides: z.boolean(),
    rock: z.enum(ROCK_KINDS).optional(),
  }),
});

const layerSchema = z.object({
  kind: z.enum(['movement', 'tactics', 'crux']),
  visible: z.boolean(),
  locked: z.boolean(),
  opacity: unit,
});

const moveNumber = z.number().int().min(1);

const betaNodeSchema = z.object({
  id,
  limb: z.enum(['LH', 'RH', 'LF', 'RF']),
  hold: z.enum([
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
  ]),
  pos: nPoint,
  move: moveNumber,
  match: moveNumber.optional(),
  note: optText,
  createdAt: isoDate,
});

const markerBase = { id, pos: nPoint, note: optText, createdAt: isoDate };

const markerSchema = z.discriminatedUnion('layer', [
  z.object({
    ...markerBase,
    layer: z.literal('tactics'),
    kind: z.enum(['clip', 'rest', 'breath', 'anchor']),
    afterMove: moveNumber.optional(),
  }),
  z.object({
    ...markerBase,
    layer: z.literal('crux'),
    kind: z.enum(['fall', 'crux', 'note']),
    move: moveNumber.optional(),
  }),
]);

const betaSchema = z.object({
  id,
  name: z.string(),
  layers: z.array(layerSchema),
  nodes: z.array(betaNodeSchema),
  markers: z.array(markerSchema),
  numbering: z.enum(['auto', 'manual']),
});

const attemptSchema = z.object({
  id,
  at: isoDate,
  result: z.enum(['fall', 'send']),
  betaId: id,
  fellAtNodeId: id.optional(),
  fellAtMove: moveNumber.optional(),
  reasons: z.array(z.enum(['foot-slip', 'missed-hold', 'pump', 'sequence', 'head', 'other'])).optional(),
  ownReasons: z.array(z.string()).optional(),
  note: optText,
});

const sessionSchema = z.object({
  id,
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startedAt: isoDate,
  note: optText,
  voiceNotes: z.array(z.object({ id, audioId: id, durationMs: z.number().min(0), createdAt: isoDate })).optional(),
  attempts: z.array(attemptSchema),
});

export const projectSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id,
    createdAt: isoDate,
    updatedAt: isoDate,
    meta: projectMetaSchema,
    background: backgroundSchema,
    betas: z.array(betaSchema).min(1),
    activeBetaId: id,
    sessions: z.array(sessionSchema),
    limbColors: z.object({ left: z.enum(LIMB_PALETTE), right: z.enum(LIMB_PALETTE) }).optional(),
    origin: z.object({ betaId: id, author: optText, at: isoDate }).optional(),
  })
  .refine((p) => p.betas.some((b) => b.id === p.activeBetaId), {
    message: 'activeBetaId does not match any beta',
    path: ['activeBetaId'],
  })
  .refine((p) => !p.limbColors || p.limbColors.left !== p.limbColors.right, {
    message: 'the two sides share a colour',
    path: ['limbColors'],
  });

export const fileEnvelopeSchema = z.object({
  format: z.literal(FILE_FORMAT),
  schemaVersion: z.number().int().min(1),
  exportedAt: isoDate,
  project: z.unknown(),
  assets: z.record(z.string(), z.object({ mime: z.string(), base64: z.string() })),
});

// Compile-time sync checks between the zod schemas and types.ts.
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const _projectInSync: Equals<z.infer<typeof projectSchema>, Project> = true;
const _fileInSync: Equals<Omit<z.infer<typeof fileEnvelopeSchema>, 'project'>, Omit<ChalkNotesFile, 'project'>> = true;
void _projectInSync;
void _fileInSync;
