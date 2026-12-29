// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The few calls the server makes to its database: the shape of Cloudflare D1, also served by
 * `sqlite.ts` (Node's own SQLite) for the tests and for a self-hosted server.
 */
export interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface Database {
  prepare(sql: string): Statement;
  /** In one transaction: all or nothing. */
  batch(statements: Statement[]): Promise<unknown>;
}
