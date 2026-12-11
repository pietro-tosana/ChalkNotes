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
};

export class ProjectParseError extends Error {
  constructor(
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ProjectParseError';
  }
}

export function migrate(raw: unknown, steps: Record<number, Step> = MIGRATIONS, target: number = SCHEMA_VERSION): Raw {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ProjectParseError('Il documento non è un oggetto JSON.');
  }
  let doc = raw as Raw;
  const declared = doc.schemaVersion;
  if (typeof declared !== 'number' || !Number.isInteger(declared) || declared < 1) {
    throw new ProjectParseError('Versione dello schema mancante o non valida.');
  }
  let version: number = declared;
  if (version > target) {
    throw new ProjectParseError(
      `Il progetto è stato creato con una versione più recente dell'app (schema ${version}). Aggiorna ChalkNotes.`,
    );
  }
  while (version < target) {
    const step = steps[version];
    if (!step) throw new ProjectParseError(`Nessuna migrazione dallo schema ${version}.`);
    doc = step(doc);
    const next = doc.schemaVersion;
    if (next !== version + 1) {
      throw new ProjectParseError(`La migrazione dallo schema ${version} non ha prodotto la versione ${version + 1}.`);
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
    throw new ProjectParseError('Il progetto non è valido.', result.error.issues);
  }
  return result.data;
}
