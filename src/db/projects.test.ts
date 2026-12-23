// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it } from 'vitest';
import { newProject } from '../model/defaults';
import { addVoiceNote } from '../model/log';
import { ChalkNotesDB } from './database';
import { projectsRepo } from './projects';

let db: ChalkNotesDB;
let repo: ReturnType<typeof projectsRepo>;
let n = 0;

beforeEach(() => {
  n += 1;
  db = new ChalkNotesDB(`test-${n}`);
  repo = projectsRepo(db);
});

describe('projectsRepo', () => {
  it('creates, reads and lists projects, newest first', async () => {
    const a = await repo.create({ name: 'A', style: 'boulder' });
    await new Promise((r) => setTimeout(r, 5));
    const b = await repo.create({ name: 'B', style: 'lead' });
    expect(await repo.get(a.id)).toEqual(a);
    const { projects, broken } = await repo.list();
    expect(projects.map((p) => p.meta.name)).toEqual(['B', 'A']);
    expect(broken).toEqual([]);
    expect(b.meta.style).toBe('lead');
  });

  it('applies a pure edit and skips the write when nothing changes', async () => {
    const a = await repo.create({ name: 'A', style: 'boulder' });
    const same = await repo.mutate(a.id, (p) => p);
    expect(same.updatedAt).toBe(a.updatedAt);
    const renamed = await repo.mutate(a.id, (p) => ({ ...p, meta: { ...p.meta, name: 'B' } }));
    expect((await repo.get(a.id))?.meta.name).toBe('B');
    expect(renamed.meta.name).toBe('B');
  });

  it('updates metadata and bumps updatedAt', async () => {
    const a = await repo.create({ name: 'A', style: 'boulder' });
    await new Promise((r) => setTimeout(r, 5));
    const updated = await repo.updateMeta(a.id, { name: 'A2', grade: '7a', style: 'lead' });
    expect(updated.meta).toEqual({ name: 'A2', grade: '7a', style: 'lead' });
    expect(updated.updatedAt > a.updatedAt).toBe(true);
    expect((await repo.get(a.id))?.meta.name).toBe('A2');
  });

  it('refuses to save an invalid document', async () => {
    const a = await repo.create({ name: 'A', style: 'boulder' });
    await expect(repo.save({ ...a, meta: { ...a.meta, name: '' } })).rejects.toThrow();
  });

  it('reports broken rows without failing the list', async () => {
    await repo.create({ name: 'ok', style: 'boulder' });
    await db.projects.add({ id: 'bad', updatedAt: '2000', doc: { schemaVersion: 1 } });
    const { projects, broken } = await repo.list();
    expect(projects).toHaveLength(1);
    expect(broken).toEqual(['bad']);
  });

  it('deletes a project with its thumb, viewport and unshared image', async () => {
    const a = await repo.create({ name: 'A', style: 'boulder' });
    const withPhoto = {
      ...a,
      background: {
        ...a.background,
        mode: 'photo' as const,
        photo: { imageId: 'img1', width: 10, height: 10, adjust: { grayscale: true, contrast: 0, brightness: 0 } },
      },
    };
    await repo.save(withPhoto);
    await db.images.add({ id: 'img1', blob: new Blob(['x']), mime: 'image/jpeg', width: 10, height: 10, createdAt: '' });
    await db.thumbs.add({ projectId: a.id, blob: new Blob(['t']) });
    await db.uiState.add({ key: `viewport:${a.id}`, value: {} });
    await repo.remove(a.id);
    expect(await repo.get(a.id)).toBeUndefined();
    expect(await db.images.count()).toBe(0);
    expect(await db.thumbs.count()).toBe(0);
    expect(await db.uiState.count()).toBe(0);
  });
});

describe('projectsRepo duplicate', () => {
  it('copies the beta with new ids, shares the photo and leaves the diary behind', async () => {
    const a = await repo.create({ name: 'A', style: 'lead', grade: '7b' });
    const original = await repo.save({
      ...a,
      background: {
        ...a.background,
        mode: 'photo',
        photo: { imageId: 'img1', width: 10, height: 10, adjust: { grayscale: true, contrast: 0, brightness: 0 } },
      },
      sessions: [{ id: 's1', day: '2026-12-01', startedAt: '2026-12-01T10:00:00.000Z', attempts: [] }],
    });
    await db.images.add({ id: 'img1', blob: new Blob(['x']), mime: 'image/jpeg', width: 10, height: 10, createdAt: '' });

    const copy = await repo.duplicate(a.id, 'A (copia)');
    expect(copy.id).not.toBe(a.id);
    expect(copy.meta).toMatchObject({ name: 'A (copia)', grade: '7b', style: 'lead' });
    expect(copy.activeBetaId).not.toBe(original.activeBetaId);
    expect(copy.sessions).toEqual([]);
    expect(copy.background.photo?.imageId).toBe('img1');
    expect((await repo.list()).projects).toHaveLength(2);

    // Deleting the original keeps the photo the copy still uses.
    await repo.remove(a.id);
    expect(await db.images.count()).toBe(1);
  });
});

describe('projectsRepo import', () => {
  const photoOf = (imageId: string) => ({
    imageId,
    width: 4,
    height: 3,
    adjust: { grayscale: true, contrast: 0, brightness: 0 },
  });

  it('imports a new project keeping its id and storing the photo under a new image id', async () => {
    const src = newProject({ name: 'Imp', style: 'lead' });
    const project = { ...src, background: { ...src.background, mode: 'photo' as const, photo: photoOf('img-file') } };
    const stored = await repo.importBundle({ project, assets: { 'img-file': { blob: new Blob(['jpg']), mime: 'image/jpeg' } } }, 'replace');
    expect(stored.id).toBe(src.id);
    expect(await repo.exists(src.id)).toBe(true);
    const imageId = stored.background.photo!.imageId;
    expect(imageId).not.toBe('img-file');
    const row = await db.images.get(imageId);
    expect(row?.mime).toBe('image/jpeg');
    expect(row?.width).toBe(4);
    const bundle = await repo.bundle(src.id);
    expect(await bundle?.assets[imageId]?.blob.text()).toBe('jpg');
  });

  it('replaces an existing project and drops its old photo, thumb and viewport', async () => {
    const a = await repo.create({ name: 'A', style: 'boulder' });
    await repo.save({ ...a, background: { ...a.background, mode: 'photo', photo: photoOf('old') } });
    await db.images.add({ id: 'old', blob: new Blob(['o']), mime: 'image/jpeg', width: 4, height: 3, createdAt: '' });
    await db.thumbs.add({ projectId: a.id, blob: new Blob(['t']) });
    await db.uiState.add({ key: `viewport:${a.id}`, value: {} });

    const incoming = { ...a, meta: { ...a.meta, name: 'A dal file' } };
    await repo.importBundle({ project: incoming, assets: {} }, 'replace');
    const { projects } = await repo.list();
    expect(projects.map((p) => p.meta.name)).toEqual(['A dal file']);
    expect(await db.images.count()).toBe(0);
    expect(await db.thumbs.count()).toBe(0);
    expect(await db.uiState.count()).toBe(0);
  });

  it('keeps both as a copy with new ids', async () => {
    const a = await repo.create({ name: 'A', style: 'boulder' });
    const copy = await repo.importBundle({ project: a, assets: {} }, 'copy', 'A (copia)');
    expect(copy.id).not.toBe(a.id);
    expect(copy.activeBetaId).not.toBe(a.activeBetaId);
    const { projects } = await repo.list();
    expect(projects.map((p) => p.meta.name).sort()).toEqual(['A', 'A (copia)']);
  });

  it('imports the cover photo and the voice notes under new ids, and deletes them with the project', async () => {
    let src = newProject({ name: 'Voce', style: 'lead' });
    src = { ...src, meta: { ...src.meta, cover: { kind: 'photo', imageId: 'cov', width: 3, height: 4 } } };
    src = addVoiceNote(src, '2026-12-13', { audioId: 'aud', durationMs: 1200 });
    const stored = await repo.importBundle(
      {
        project: src,
        assets: {
          cov: { blob: new Blob(['c']), mime: 'image/jpeg' },
          aud: { blob: new Blob(['a']), mime: 'audio/mp4' },
        },
      },
      'copy',
      'Voce (copia)',
    );
    const cover = stored.meta.cover;
    expect(cover?.kind === 'photo' && cover.imageId).not.toBe('cov');
    const audioId = stored.sessions[0]!.voiceNotes![0]!.audioId;
    expect(audioId).not.toBe('aud');
    expect((await db.audio.get(audioId))?.durationMs).toBe(1200);
    const bundle = await repo.bundle(stored.id);
    expect(Object.keys(bundle!.assets)).toHaveLength(2);
    expect(await bundle!.assets[audioId]!.blob.text()).toBe('a');

    await repo.remove(stored.id);
    expect(await db.images.count()).toBe(0);
    expect(await db.audio.count()).toBe(0);
  });

  it('refuses a bundle whose photo is missing', async () => {
    const src = newProject({ name: 'X', style: 'lead' });
    const project = { ...src, background: { ...src.background, mode: 'photo' as const, photo: photoOf('nope') } };
    await expect(repo.importBundle({ project, assets: {} }, 'replace')).rejects.toThrow();
    expect(await repo.exists(src.id)).toBe(false);
  });
});
