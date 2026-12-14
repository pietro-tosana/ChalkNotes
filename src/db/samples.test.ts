import { beforeEach, describe, expect, it } from 'vitest';
import { getOnboarding, resetOnboardingForTests } from '../store/onboarding';
import { ChalkNotesDB } from './database';
import { projectsRepo } from './projects';
import { addSampleProjects, seedSamplesOnce } from './samples';

let db: ChalkNotesDB;
let n = 0;

beforeEach(() => {
  n += 1;
  db = new ChalkNotesDB(`samples-${n}`);
  resetOnboardingForTests();
});

describe('example projects', () => {
  it('fill an empty library once, the boulder first', async () => {
    await seedSamplesOnce(db);
    const { projects } = await projectsRepo(db).list();
    expect(projects.map((p) => p.meta.name)).toEqual(['Burden of Dreams', 'Cobra Crack']);
    expect(getOnboarding().samples).toBe(true);

    // Deleted, they do not come back.
    await db.projects.clear();
    await seedSamplesOnce(db);
    expect(await db.projects.count()).toBe(0);
  });

  it('leave a library that already has projects alone', async () => {
    await projectsRepo(db).create({ name: 'Bimbaluna', style: 'lead' });
    await seedSamplesOnce(db);
    expect(await db.projects.count()).toBe(1);
    expect(getOnboarding().samples).toBe(true);
  });

  it('can be added again from Profile, as new projects', async () => {
    const first = await addSampleProjects(db);
    const second = await addSampleProjects(db);
    expect(await db.projects.count()).toBe(4);
    expect(second[0]!.id).not.toBe(first[0]!.id);
  });
});
