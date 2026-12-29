// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { ChalkNotesDB } from '../db/database';
import { communityRepo } from '../db/community';
import { projectsRepo } from '../db/projects';
import { addMarker, addNode, setLayer, updateMarker, updateNode } from '../model/edit';
import { newProject } from '../model/defaults';
import { parseProject } from '../model/migrations';
import type { ProjectLocation } from '../model/types';
import { publicNotes, spotOf } from './actions';
import { newDeviceKey } from './keys';

const at = (location?: ProjectLocation) => newProject({ name: 'Via', style: 'lead', crag: 'Muro', ...(location ? { location } : {}) });

describe('what goes public', () => {
  it('places a beta on its crag, or on the point the climber chose', () => {
    expect(spotOf(at())).toBeNull();
    expect(spotOf(at({ refs: [], lat: 45, lon: 7, coordsFrom: 'device' }))).toEqual({ kind: 'pin', name: 'Muro', lat: 45, lon: 7 });
    const refs = [
      { source: 'osm' as const, id: 'node/2', kind: 'route' as const, name: 'Via' },
      { source: 'osm' as const, id: 'node/1', kind: 'crag' as const, name: 'Sergent' },
    ];
    expect(spotOf(at({ refs, lat: 45, lon: 7, coordsFrom: 'catalog' }))).toEqual({ kind: 'crag', name: 'Sergent' });
  });

  it('counts the notes on holds and markers, without the hidden layers', () => {
    let p = addNode(at(), 'LH', { x: 0.5, y: 0.5 }, 'n');
    p = updateNode(p, 'n', { note: 'crimp hard' });
    p = addMarker(p, 'note', { x: 0.2, y: 0.4 }, 'm');
    p = updateMarker(p, 'm', { note: 'breathe' });
    expect(publicNotes(p)).toBe(2);
    expect(publicNotes(setLayer(p, 'crux', { visible: false }))).toBe(1);
  });
});

describe('on the device', () => {
  it('keeps the profile with a key that signs but cannot be read', async () => {
    const repo = communityRepo(new ChalkNotesDB('community-test'));
    const key = await newDeviceKey();
    expect(key.privateKey.extractable).toBe(false);
    expect(await repo.getProfile()).toBeNull();
    await repo.setPublished('p1', { id: 'b1', payload: '1a' });
    await repo.setPublished('p2', { id: 'b2', payload: '1b' });
    await repo.dropPublished('b1');
    expect(await repo.published()).toEqual({ p2: { id: 'b2', payload: '1b' } });
    expect(await repo.reporterId()).toBe(await repo.reporterId());
    await repo.forget();
    expect(await repo.published()).toEqual({});
  });

  it('takes a name off the saved copies without touching their date', async () => {
    const repo = projectsRepo(new ChalkNotesDB('authors-test'));
    const p = { ...at(), origin: { betaId: 'b', author: 'marta', at: '2027-01-10T10:00:00.000Z' } };
    await repo.importBundle({ project: p, assets: {} }, 'replace');
    const before = (await repo.get(p.id))!;
    expect(await repo.authors()).toEqual(['marta']);
    await repo.dropAuthors((name, saved) => name === 'marta' && saved > '2027');
    const after = (await repo.get(p.id))!;
    expect(after.origin).toEqual({ betaId: 'b', at: '2027-01-10T10:00:00.000Z' });
    expect(after.updatedAt).toBe(before.updatedAt);
  });
});

it('migration v17 → v18 keeps a project as it was', () => {
  const { origin: _none, ...p } = at();
  const old = { ...p, schemaVersion: 17 };
  expect(parseProject(old)).toEqual(p);
});
