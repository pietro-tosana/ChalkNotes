// SPDX-License-Identifier: AGPL-3.0-only
import { cleanUp, handle } from './api';
import type { Database } from './db';

/** The API on Cloudflare Workers + D1 (`server/wrangler.jsonc`). */
interface Bindings {
  DB: Database;
  WRITES?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const envOf = ({ DB, WRITES }: Bindings) => ({
  db: DB,
  ...(WRITES ? { allow: async (key: string) => (await WRITES.limit({ key })).success } : {}),
});

export default {
  fetch: (request: Request, env: Bindings) => handle(request, envOf(env)),
  scheduled: (_event: unknown, env: Bindings) => cleanUp(envOf(env)),
};
