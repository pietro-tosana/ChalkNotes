// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { cloneWithNewIds } from '../../model/copy';
import { newProject } from '../../model/defaults';
import { addMarker, addNode } from '../../model/edit';
import { addVoiceNote } from '../../model/log';
import type { Project } from '../../model/types';
import { base64ToBlob, blobToBase64 } from './base64';
import { exportFileName, parseChalkNotesFile, ProjectFileError, serializeFile, toChalkNotesFile } from './projectFile';

function withPhoto(p: Project, imageId = 'img-1'): Project {
  return {
    ...p,
    background: {
      ...p.background,
      mode: 'photo',
      photo: { imageId, width: 4, height: 3, adjust: { grayscale: true, contrast: 30, brightness: 0 } },
    },
  };
}

const bytes = new Uint8Array(70_000).map((_, i) => (i * 7) % 256);

describe('base64', () => {
  it('round trips binary data larger than one chunk', async () => {
    const b64 = await blobToBase64(new Blob([bytes]));
    const back = new Uint8Array(await base64ToBlob(b64, 'image/jpeg').arrayBuffer());
    expect(back).toEqual(bytes);
  });
});

describe('ChalkNotes file', () => {
  it('round trips a project with its photo', async () => {
    let p = withPhoto(newProject({ name: 'Bimbaluna', grade: '7b+', style: 'lead' }));
    p = addNode(p, 'LH', { x: 0.2, y: 0.3 });
    const file = await toChalkNotesFile({ project: p, assets: { 'img-1': { blob: new Blob([bytes], { type: 'image/jpeg' }), mime: 'image/jpeg' } } });
    expect(Object.keys(file.assets)).toEqual(['img-1']);

    const parsed = parseChalkNotesFile(serializeFile(file));
    expect(parsed.project).toEqual(p);
    expect(parsed.photoMissing).toBeUndefined();
    expect(parsed.assets['img-1']?.mime).toBe('image/jpeg');
    expect(new Uint8Array(await parsed.assets['img-1']!.blob.arrayBuffer())).toEqual(bytes);
  });

  it('round trips a blueprint project without assets', async () => {
    const p = newProject({ name: 'Blu', style: 'boulder' });
    const file = await toChalkNotesFile({ project: p, assets: {} });
    expect(file.assets).toEqual({});
    expect(parseChalkNotesFile(serializeFile(file))).toEqual({ project: p, assets: {} });
  });

  it('migrates projects exported by an older version', async () => {
    const p = newProject({ name: 'Vecchio', style: 'lead' });
    const old = { ...p, schemaVersion: 1, meta: { ...p.meta, style: 'multipitch' } };
    const text = JSON.stringify({ format: 'chalknotes', schemaVersion: 1, exportedAt: 'x', project: old, assets: {} });
    expect(parseChalkNotesFile(text).project.meta.style).toBe('lead');
  });

  it('falls back to the blueprint when the photo data is missing or broken', async () => {
    const p = withPhoto(newProject({ name: 'Foto', style: 'boulder' }));
    const file = await toChalkNotesFile({ project: p, assets: {} });
    const parsed = parseChalkNotesFile(serializeFile(file));
    expect(parsed.photoMissing).toBe(true);
    expect(parsed.project.background.mode).toBe('blueprint');
    expect(parsed.project.background.photo).toBeUndefined();

    const broken = { ...file, assets: { 'img-1': { mime: 'image/jpeg', base64: '%%%not base64' } } };
    expect(parseChalkNotesFile(JSON.stringify(broken)).photoMissing).toBe(true);
  });

  it('carries the cover photo and the voice notes, and drops the ones whose data is missing', async () => {
    let p = newProject({ name: 'Voce', style: 'lead' });
    p = { ...p, meta: { ...p.meta, cover: { kind: 'photo', imageId: 'cov-1', width: 3, height: 4 } } };
    p = addVoiceNote(p, '2026-12-12', { audioId: 'aud-1', durationMs: 1500 }, new Date(2026, 11, 12, 10));
    p = addVoiceNote(p, '2026-12-13', { audioId: 'aud-2', durationMs: 2500 }, new Date(2026, 11, 13, 10));
    const sound = new Blob([bytes.subarray(0, 900)], { type: 'audio/mp4' });
    const file = await toChalkNotesFile({
      project: p,
      assets: {
        'cov-1': { blob: new Blob([bytes.subarray(0, 50)], { type: 'image/jpeg' }), mime: 'image/jpeg' },
        'aud-1': { blob: sound, mime: 'audio/mp4' },
        'aud-2': { blob: sound, mime: 'audio/mp4' },
        unrelated: { blob: sound, mime: 'audio/mp4' },
      },
    });
    expect(Object.keys(file.assets).sort()).toEqual(['aud-1', 'aud-2', 'cov-1']);
    const parsed = parseChalkNotesFile(serializeFile(file));
    expect(parsed.project).toEqual(p);
    expect(parsed.mediaMissing).toBeUndefined();
    expect(new Uint8Array(await parsed.assets['aud-2']!.blob.arrayBuffer())).toEqual(bytes.subarray(0, 900));

    const { 'cov-1': _c, 'aud-1': _a, ...rest } = file.assets;
    const partial = parseChalkNotesFile(JSON.stringify({ ...file, assets: rest }));
    expect(partial.mediaMissing).toBe(true);
    expect(partial.project.meta.cover).toBeUndefined();
    expect(partial.project.sessions.map((s) => s.voiceNotes?.map((v) => v.audioId))).toEqual([undefined, ['aud-2']]);
  });

  it('rejects files that are not ChalkNotes backups, with readable messages', async () => {
    expect(() => parseChalkNotesFile('{nope')).toThrow(ProjectFileError);
    expect(() => parseChalkNotesFile('{"hello":1}')).toThrow('not a ChalkNotes backup');
    const p = newProject({ name: 'X', style: 'lead' });
    const future = JSON.stringify({ format: 'chalknotes', schemaVersion: 99, exportedAt: 'x', project: { ...p, schemaVersion: 99 }, assets: {} });
    expect(() => parseChalkNotesFile(future)).toThrow('newer version');
    const invalid = JSON.stringify({ format: 'chalknotes', schemaVersion: 2, exportedAt: 'x', project: { ...p, betas: [] }, assets: {} });
    expect(() => parseChalkNotesFile(invalid)).toThrow('not valid');
  });

  it('builds a safe file name', () => {
    const p = newProject({ name: 'Già Più / Dura!', grade: '7b+', style: 'lead' });
    expect(exportFileName(p, new Date(2026, 11, 10))).toBe('gia-piu-dura-7b-2026-12-10.chalknotes.json');
    expect(exportFileName(newProject({ name: '***', style: 'lead' }), new Date(2026, 0, 2))).toBe('project-2026-01-02.chalknotes.json');
  });
});

describe('cloneWithNewIds', () => {
  it('gives the project, betas, nodes and markers new ids and keeps everything else', () => {
    let p = newProject({ name: 'A', style: 'lead' });
    p = addNode(p, 'RF', { x: 0.5, y: 0.5 });
    p = addMarker(p, 'clip', { x: 0.1, y: 0.1 });
    const c = cloneWithNewIds(p, 'A (copia)');
    expect(c.id).not.toBe(p.id);
    expect(c.meta.name).toBe('A (copia)');
    expect(c.betas[0]!.id).not.toBe(p.betas[0]!.id);
    expect(c.activeBetaId).toBe(c.betas[0]!.id);
    expect(c.betas[0]!.nodes[0]!.id).not.toBe(p.betas[0]!.nodes[0]!.id);
    expect(c.betas[0]!.markers[0]!.id).not.toBe(p.betas[0]!.markers[0]!.id);
    const strip = (x: Project) => ({
      ...x,
      id: '',
      meta: { ...x.meta, name: '' },
      activeBetaId: '',
      betas: x.betas.map((b) => ({ ...b, id: '', nodes: b.nodes.map((n) => ({ ...n, id: '' })), markers: b.markers.map((m) => ({ ...m, id: '' })) })),
    });
    expect(strip(c)).toEqual(strip(p));
  });
});
