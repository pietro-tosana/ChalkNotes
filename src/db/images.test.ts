import { describe, expect, it } from 'vitest';
import { newProject } from '../model/defaults';
import { ChalkNotesDB } from './database';
import { imagesRepo } from './images';
import { projectsRepo } from './projects';
import { uiStateRepo } from './uiState';

describe('imagesRepo', () => {
  it('deletes only images no project references', async () => {
    const db = new ChalkNotesDB('images-gc');
    const images = imagesRepo(db);
    const projects = projectsRepo(db);
    const used = await images.add(new Blob(['a'], { type: 'image/jpeg' }), 10, 10);
    const orphan = await images.add(new Blob(['b'], { type: 'image/jpeg' }), 10, 10);
    const p = newProject({ name: 'A', style: 'boulder' });
    p.background.photo = { imageId: used, width: 10, height: 10, adjust: { grayscale: true, contrast: 0, brightness: 0 } };
    await projects.save(p);
    expect(await images.collectGarbage()).toBe(1);
    expect(await images.getBlob(used)).toBeDefined();
    expect(await images.getBlob(orphan)).toBeUndefined();
  });
});

describe('uiStateRepo', () => {
  it('stores a viewport and rejects garbage', async () => {
    const db = new ChalkNotesDB('ui-state');
    const ui = uiStateRepo(db);
    expect(await ui.getViewport('p')).toBeUndefined();
    await ui.setViewport('p', { x: 1, y: 2, scale: 3 });
    expect(await ui.getViewport('p')).toEqual({ x: 1, y: 2, scale: 3 });
    await db.uiState.put({ key: 'viewport:q', value: { x: 'a' } });
    expect(await ui.getViewport('q')).toBeUndefined();
  });
});
