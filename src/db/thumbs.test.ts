// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it } from 'vitest';
import { ChalkNotesDB } from './database';
import { projectsRepo } from './projects';
import { thumbsRepo } from './thumbs';

let db: ChalkNotesDB;
let n = 0;

beforeEach(() => {
  n += 1;
  db = new ChalkNotesDB(`thumbs-${n}`);
});

describe('thumbsRepo', () => {
  it('stores a preview only for the current version of an existing project', async () => {
    const projects = projectsRepo(db);
    const thumbs = thumbsRepo(db);
    const a = await projects.create({ name: 'A', style: 'boulder' });
    expect(await thumbs.put(a.id, new Blob(['1']), a.updatedAt, 'light')).toBe(true);
    expect((await thumbs.all()).map((r) => [r.updatedAt, r.look])).toEqual([[a.updatedAt, 'light']]);

    expect(await thumbs.put(a.id, new Blob(['2']), 'older', 'light')).toBe(false);
    expect(await thumbs.put('gone', new Blob(['3']), a.updatedAt, 'light')).toBe(false);
    expect(await db.thumbs.count()).toBe(1);
  });
});
