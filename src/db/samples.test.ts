import { beforeEach, describe, expect, it } from 'vitest';
import { getOnboarding, resetOnboardingForTests } from '../store/onboarding';
import { ChalkNotesDB } from './database';
import { projectsRepo } from './projects';
import { addSampleProjects, seedSamplesOnce } from './samples';

let db: ChalkNotesDB;
let n = 0;
const photo = async () => new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
const noPhoto = async () => null;

beforeEach(() => {
  n += 1;
  db = new ChalkNotesDB(`samples-${n}`);
  resetOnboardingForTests();
});

describe('example projects', () => {
  it('fill an empty library once, the boulder first, on its photo', async () => {
    await seedSamplesOnce(db, photo);
    const { projects } = await projectsRepo(db).list();
    expect(projects.map((p) => p.meta.name)).toEqual(['Burden of Dreams', 'Cobra Crack']);
    expect(getOnboarding().samples).toBe(true);
    const bg = projects[0]!.background;
    expect(bg.mode).toBe('photo');
    expect((await db.images.get(bg.photo!.imageId))?.width).toBe(399);

    // Deleted, they do not come back.
    await db.projects.clear();
    await seedSamplesOnce(db, photo);
    expect(await db.projects.count()).toBe(0);
  });

  it('draw the boulder on the blueprint when its photo cannot be loaded', async () => {
    const [boulder] = await addSampleProjects(db, new Date(), noPhoto);
    expect(boulder!.background.mode).toBe('blueprint');
    expect(boulder!.background.photo).toBeUndefined();
    expect(await db.images.count()).toBe(0);
  });

  it('leave a library that already has projects alone', async () => {
    await projectsRepo(db).create({ name: 'Bimbaluna', style: 'lead' });
    await seedSamplesOnce(db, photo);
    expect(await db.projects.count()).toBe(1);
    expect(getOnboarding().samples).toBe(true);
  });

  it('can be added again from Profile, as new projects with their own photo', async () => {
    const first = await addSampleProjects(db, new Date(), photo);
    const second = await addSampleProjects(db, new Date(), photo);
    expect(await db.projects.count()).toBe(4);
    expect(await db.images.count()).toBe(2);
    expect(second[0]!.id).not.toBe(first[0]!.id);
  });
});
