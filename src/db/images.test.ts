// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newProject } from '../model/defaults';
import { addVoiceNote } from '../model/log';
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

  it('keeps cover photos and voice notes a project points at, and drops orphan sounds', async () => {
    const db = new ChalkNotesDB('images-gc-media');
    const images = imagesRepo(db);
    const projects = projectsRepo(db);
    const cover = await images.add(new Blob(['c'], { type: 'image/jpeg' }), 10, 10);
    await db.audio.bulkAdd([
      { id: 'used', blob: new Blob(['u']), mime: 'audio/mp4', durationMs: 1, createdAt: '' },
      { id: 'orphan', blob: new Blob(['o']), mime: 'audio/mp4', durationMs: 1, createdAt: '' },
    ]);
    let p = newProject({ name: 'A', style: 'boulder' });
    p = { ...p, meta: { ...p.meta, cover: { kind: 'photo', imageId: cover, width: 10, height: 10 } } };
    p = addVoiceNote(p, '2026-12-13', { audioId: 'used', durationMs: 1 });
    await projects.save(p);
    expect(await images.collectGarbage()).toBe(1);
    expect(await images.getBlob(cover)).toBeDefined();
    expect(await db.audio.toCollection().primaryKeys()).toEqual(['used']);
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

  it('keeps the profile photo out of the media garbage collection', async () => {
    const db = new ChalkNotesDB('ui-state-photo');
    const ui = uiStateRepo(db);
    expect(await ui.getProfilePhoto()).toBeUndefined();
    await ui.setProfilePhoto(new Blob(['jpeg'], { type: 'image/jpeg' }));
    await imagesRepo(db).collectGarbage();
    const photo = await ui.getProfilePhoto();
    expect(photo).toBeInstanceOf(Blob);
    expect(photo!.type).toBe('image/jpeg');
    await ui.setProfilePhoto(null);
    expect(await ui.getProfilePhoto()).toBeUndefined();
  });
});
