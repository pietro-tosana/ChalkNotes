// SPDX-License-Identifier: AGPL-3.0-only
import { projectSchema } from './schema';
import { SCHEMA_VERSION, type Project } from './types';

/**
 * Upgrades a raw document one version at a time until SCHEMA_VERSION.
 * To change the schema: bump SCHEMA_VERSION in types.ts, add a step here keyed by
 * the version it upgrades FROM, and add a test with a fixture of the old shape.
 */
type Raw = Record<string, unknown>;
type Step = (doc: Raw) => Raw;

export const MIGRATIONS: Record<number, Step> = {
  // v1 → v2: the "Multi-pitch" style was removed; those projects become "Lead".
  1: (doc) => {
    const meta = doc.meta as Raw | undefined;
    const style = meta?.style === 'multipitch' ? 'lead' : meta?.style;
    return { ...doc, schemaVersion: 2, ...(meta ? { meta: { ...meta, style } } : {}) };
  },
  // v2 → v3: the attempt log. Existing projects start with no sessions.
  2: (doc) => ({ ...doc, schemaVersion: 3, sessions: [] }),
  // v3 → v4: optional `meta.area` tag. Nothing to convert; the bump makes older apps refuse
  // v4 files instead of silently dropping the area.
  3: (doc) => ({ ...doc, schemaVersion: 4 }),
  // v4 → v5: new hold types (jug, two- and three-finger pockets). Nothing to convert; the bump
  // makes older apps refuse v5 files instead of failing on an unknown hold type.
  4: (doc) => ({ ...doc, schemaVersion: 5 }),
  // v5 → v6: `background.blueprint.sides`, the drawn sides of the route. On for every project,
  // existing ones included.
  5: (doc) => {
    const bg = doc.background as Raw | undefined;
    const blueprint = bg?.blueprint as Raw | undefined;
    return {
      ...doc,
      schemaVersion: 6,
      ...(bg && blueprint ? { background: { ...bg, blueprint: { ...blueprint, sides: true } } } : {}),
    };
  },
  // v6 → v7: optional `meta.location`, the link to a crag catalog (OSM, OpenBeta). Nothing to
  // convert; the bump makes older apps refuse v7 files instead of silently dropping the link.
  6: (doc) => ({ ...doc, schemaVersion: 7 }),
  // v7 → v8: new hold types (microcrimp, knob, gaston, crack) and the optional `match` of a hand
  // node (a hold matched by the other hand). Nothing to convert; the bump makes older apps refuse
  // v8 files instead of failing on an unknown hold type or dropping the match.
  7: (doc) => ({ ...doc, schemaVersion: 8 }),
  // v8 → v9: the 'crux' marker (a key on the wall) and optional per-route `limbColors`. Nothing to
  // convert; the bump makes older apps refuse v9 files instead of failing on the new marker.
  8: (doc) => ({ ...doc, schemaVersion: 9 }),
  // v9 → v10: the 'anchor' tactical marker (the chain at the top). Nothing to convert; the bump
  // makes older apps refuse v10 files instead of failing on the new marker.
  9: (doc) => ({ ...doc, schemaVersion: 10 }),
  // v10 → v11: optional `meta.cover` (a photo or an emoji as the project's picture) and the voice
  // notes of a diary day (`sessions[].voiceNotes`). Nothing to convert; the bump makes older apps
  // refuse v11 files instead of silently dropping the cover and the recordings.
  10: (doc) => ({ ...doc, schemaVersion: 11 }),
  // v11 → v12: optional `background.blueprint.rock`, the rock tint and texture of the sheet.
  // Nothing to convert; the bump makes older apps refuse v12 files instead of dropping the rock.
  11: (doc) => ({ ...doc, schemaVersion: 12 }),
  // v12 → v13: the 'conglomerate' rock. Nothing to convert; the bump makes older apps refuse v13
  // files instead of failing on the new rock.
  12: (doc) => ({ ...doc, schemaVersion: 13 }),
  // v13 → v14: the jams as hold types (finger jam, fist jam, foot jam, knee bar). Nothing to
  // convert; the bump makes older apps refuse v14 files instead of failing on an unknown hold type.
  13: (doc) => ({ ...doc, schemaVersion: 14 }),
  // v14 → v15: `meta.location.coordsFrom` 'map', a pin dropped on the map. Nothing to convert; the
  // bump makes older apps refuse v15 files instead of failing on the new value.
  14: (doc) => ({ ...doc, schemaVersion: 15 }),
  // v15 → v16: `match` on a foot, the foot swap. Nothing to convert; the bump makes older apps
  // refuse v16 files instead of dropping the swap.
  15: (doc) => ({ ...doc, schemaVersion: 16 }),
  // v16 → v17: a fall can have several reasons, also in the climber's own words (`ownReasons`):
  // the one `reason` of an attempt becomes a list.
  16: (doc) => ({
    ...doc,
    schemaVersion: 17,
    sessions: ((doc.sessions as Raw[] | undefined) ?? []).map((s) => ({
      ...s,
      attempts: ((s.attempts as Raw[] | undefined) ?? []).map(({ reason, ...a }) => (reason ? { ...a, reasons: [reason] } : a)),
    })),
  }),
  // v17 → v18: a project saved from a public beta names it (`origin`, optional).
  17: (doc) => ({ ...doc, schemaVersion: 18 }),
};

export class ProjectParseError extends Error {
  constructor(
    message: string,
    readonly details?: unknown,
    /** 'newer': made by a newer app (the user should update); 'invalid': anything else. */
    readonly kind: 'newer' | 'invalid' = 'invalid',
  ) {
    super(message);
    this.name = 'ProjectParseError';
  }
}

export function migrate(raw: unknown, steps: Record<number, Step> = MIGRATIONS, target: number = SCHEMA_VERSION): Raw {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ProjectParseError('The document is not a JSON object.');
  }
  let doc = raw as Raw;
  const declared = doc.schemaVersion;
  if (typeof declared !== 'number' || !Number.isInteger(declared) || declared < 1) {
    throw new ProjectParseError('Missing or invalid schema version.');
  }
  let version: number = declared;
  if (version > target) {
    throw new ProjectParseError(`The project was made by a newer version of the app (schema ${version}).`, undefined, 'newer');
  }
  while (version < target) {
    const step = steps[version];
    if (!step) throw new ProjectParseError(`No migration from schema ${version}.`);
    doc = step(doc);
    const next = doc.schemaVersion;
    if (next !== version + 1) {
      throw new ProjectParseError(`The migration from schema ${version} did not produce version ${version + 1}.`);
    }
    version = version + 1;
  }
  return doc;
}

/** The single entry point for any project coming from IndexedDB or a file. */
export function parseProject(raw: unknown): Project {
  const migrated = migrate(raw);
  const result = projectSchema.safeParse(migrated);
  if (!result.success) {
    throw new ProjectParseError('The project is not valid.', result.error.issues);
  }
  return result.data;
}
