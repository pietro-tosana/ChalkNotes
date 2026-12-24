// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newProject } from '../model/defaults';
import { parseProject } from '../model/migrations';
import { startAutosave } from './autosave';
import { beginBatch, cancelBatch, endBatch, redo, undo, useDocument } from './documentStore';

const doc = () => useDocument.getState();
const history = () => useDocument.temporal.getState();
const photo = { imageId: 'img', width: 2000, height: 1000 };

afterEach(() => {
  doc().unload();
  vi.useRealTimers();
});

describe('documentStore', () => {
  it('loads with an empty history', () => {
    doc().load(newProject({ name: 'A', style: 'boulder' }));
    expect(history().pastStates).toHaveLength(0);
    expect(doc().project?.meta.name).toBe('A');
  });

  it('switches pattern and mode with undo/redo', () => {
    doc().load(newProject({ name: 'A', style: 'boulder' }));
    doc().setBlueprintPattern('dots');
    expect(doc().project?.background.blueprint.pattern).toBe('dots');
    undo();
    expect(doc().project?.background.blueprint.pattern).toBe('grid');
    redo();
    expect(doc().project?.background.blueprint.pattern).toBe('dots');
  });

  it('sets and removes the rock of the blueprint, one undo step each, and stays valid', () => {
    doc().load(newProject({ name: 'A', style: 'boulder' }));
    doc().setBlueprintRock('gneiss');
    expect(doc().project?.background.blueprint.rock).toBe('gneiss');
    expect(parseProject(doc().project).background.blueprint.rock).toBe('gneiss');
    doc().setBlueprintRock(undefined);
    expect('rock' in doc().project!.background.blueprint).toBe(false);
    undo();
    expect(doc().project?.background.blueprint.rock).toBe('gneiss');
    undo();
    expect(doc().project?.background.blueprint.rock).toBeUndefined();
  });

  it('cannot show a photo that does not exist', () => {
    doc().load(newProject({ name: 'A', style: 'boulder' }));
    const before = doc().project;
    doc().setBackgroundMode('photo');
    expect(doc().project).toBe(before);
  });

  it('a photo on an empty project sets the box ratio and stays valid', () => {
    doc().load(newProject({ name: 'A', style: 'boulder' }));
    doc().setPhoto(photo);
    const p = doc().project!;
    expect(p.background.mode).toBe('photo');
    expect(p.background.aspectRatio).toBe(2);
    expect(p.background.photo?.adjust).toEqual({ grayscale: true, contrast: 30, brightness: 0 });
    expect(parseProject(p)).toEqual(p);
    doc().setBackgroundMode('blueprint');
    expect(doc().project?.background.photo).toBeDefined();
  });

  it('keeps the ratio when the project already has content', () => {
    const p = newProject({ name: 'A', style: 'boulder' });
    p.betas[0]!.markers.push({ id: 'm', layer: 'crux', kind: 'fall', pos: { x: 0.5, y: 0.5 }, createdAt: '' });
    doc().load(p);
    doc().setPhoto(photo);
    expect(doc().project?.background.aspectRatio).toBe(p.background.aspectRatio);
  });

  it('groups a slider drag into one undo step', () => {
    doc().load(newProject({ name: 'A', style: 'boulder' }));
    doc().setPhoto(photo);
    const past = history().pastStates.length;
    beginBatch();
    for (const c of [10, 20, 30, 40]) doc().setPhotoAdjust({ contrast: c });
    endBatch();
    expect(history().pastStates.length).toBe(past + 1);
    undo();
    expect(doc().project?.background.photo?.adjust.contrast).toBe(30);
  });
});

describe('cancelBatch', () => {
  it('restores the starting state without an undo step', () => {
    doc().load(newProject({ name: 'A', style: 'boulder' }));
    const start = doc().project;
    beginBatch();
    doc().setBlueprintPattern('dots');
    cancelBatch();
    expect(doc().project).toBe(start);
    expect(history().pastStates).toHaveLength(0);
  });
});

describe('autosave', () => {
  it('debounces changes and skips the initial load', async () => {
    vi.useFakeTimers();
    const save = vi.fn(async (_p: unknown) => {});
    const autosave = startAutosave(save, { delay: 400 });
    doc().load(newProject({ name: 'A', style: 'boulder' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).not.toHaveBeenCalled();

    doc().setBlueprintPattern('dots');
    doc().setBlueprintPattern('blank');
    await vi.advanceTimersByTimeAsync(399);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0]).toMatchObject({ background: { blueprint: { pattern: 'blank' } } });
    autosave.stop();
  });

  it('flush writes the pending change immediately', async () => {
    vi.useFakeTimers();
    const save = vi.fn(async (_p: unknown) => {});
    const autosave = startAutosave(save);
    doc().load(newProject({ name: 'A', style: 'boulder' }));
    doc().setBlueprintPattern('dots');
    await autosave.flush();
    expect(save).toHaveBeenCalledTimes(1);
    await autosave.flush();
    expect(save).toHaveBeenCalledTimes(1);
    autosave.stop();
  });
});
