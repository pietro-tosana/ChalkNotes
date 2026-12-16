// SPDX-License-Identifier: MPL-2.0
import { beforeEach, describe, expect, it } from 'vitest';
import { getOnboarding, markSamplesOffered, resetOnboardingForTests } from '../store/onboarding';
import { ChalkNotesDB } from './database';
import { projectsRepo } from './projects';
import { addSampleProjects, seedSamplesOnce } from './samples';

let db: ChalkNotesDB;
let n = 0;
const photo = async () => new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
const noPhoto = async () => null;
const names = async () => (await projectsRepo(db).list()).projects.map((p) => p.meta.name);

beforeEach(() => {
  n += 1;
  db = new ChalkNotesDB(`samples-${n}`);
  resetOnboardingForTests();
});

describe('example projects', () => {
  it('fill an empty library once, Burden of Dreams first, Kosterlitz on its photo', async () => {
    await seedSamplesOnce(db, photo);
    expect(await names()).toEqual(['Burden of Dreams', 'Cobra Crack', 'Kosterlitz']);
    expect(getOnboarding().offered).toEqual(['burden', 'cobra', 'kosterlitz']);
    const { projects } = await projectsRepo(db).list();
    expect(projects.filter((p) => p.background.mode === 'photo').map((p) => p.meta.name)).toEqual(['Kosterlitz']);
    expect(await db.images.count()).toBe(1);

    // Deleted, they do not come back.
    await db.projects.clear();
    await seedSamplesOnce(db, photo);
    expect(await db.projects.count()).toBe(0);
  });

  it('are added under the projects of a library that has some, which stay first', async () => {
    const mine = await projectsRepo(db).create({ name: 'Bimbaluna', style: 'lead' });
    await seedSamplesOnce(db, photo);
    expect(await names()).toEqual(['Bimbaluna', 'Burden of Dreams', 'Cobra Crack', 'Kosterlitz']);
    expect((await projectsRepo(db).get(mine.id))?.updatedAt).toBe(mine.updatedAt);
  });

  it('after Beta 2, add only the ones the device does not hold yet', async () => {
    await addSampleProjects(db, new Date(), photo, ['burden', 'cobra']);
    // Beta 2 left only `samples: true`, with no record of what was added.
    markLegacy();
    await seedSamplesOnce(db, photo);
    expect((await names()).sort()).toEqual(['Burden of Dreams', 'Cobra Crack', 'Kosterlitz']);
  });

  it('after a new example ships, add just that one', async () => {
    markSamplesOffered(['burden', 'cobra']);
    await seedSamplesOnce(db, photo);
    expect(await names()).toEqual(['Kosterlitz']);
  });

  it('draw a boulder on the blueprint when its photo cannot be loaded', async () => {
    const [boulder] = await addSampleProjects(db, new Date(), noPhoto, ['kosterlitz']);
    expect(boulder!.background.mode).toBe('blueprint');
    expect(boulder!.background.photo).toBeUndefined();
    expect(await db.images.count()).toBe(0);
  });

  it('can be added again from Profile, as new projects with their own photos', async () => {
    const first = await addSampleProjects(db, new Date(), photo);
    const second = await addSampleProjects(db, new Date(), photo);
    expect(await db.projects.count()).toBe(6);
    expect(await db.images.count()).toBe(2);
    expect(second[0]!.id).not.toBe(first[0]!.id);
  });
});

/** The state Beta 2 left behind: examples offered, but no list of which. */
function markLegacy() {
  resetOnboardingForTests({ samples: true, seen: [] });
}
