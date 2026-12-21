// SPDX-License-Identifier: MPL-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Every source file carries the MPL-2.0 SPDX line in its first line (see CONTRIBUTING.md). */
const ROOTS = ['src', 'tests', 'scripts'];
const EXTRA = ['vite.config.ts', 'playwright.config.ts'];
const EXTS = new Set(['.ts', '.tsx', '.mjs', '.css']);

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return EXTS.has(extname(e.name)) ? [path] : [];
  });
}

describe('license headers', () => {
  it('every source file starts with the MPL-2.0 SPDX identifier', () => {
    const files = [...ROOTS.flatMap(sources), ...EXTRA];
    expect(files.length).toBeGreaterThan(100);
    const missing = files.filter(
      (f) => !readFileSync(f, 'utf8').split('\n', 1)[0]?.includes('SPDX-License-Identifier: MPL-2.0'),
    );
    expect(missing).toEqual([]);
  });
});
