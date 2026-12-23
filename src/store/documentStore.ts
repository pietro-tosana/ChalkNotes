// SPDX-License-Identifier: AGPL-3.0-only
import { create } from 'zustand';
import { temporal } from 'zundo';
import type {
  BackgroundMode,
  BlueprintPattern,
  PhotoAdjustments,
  PhotoSource,
  Project,
  RockKind,
} from '../model/types';

/**
 * The open project document, with undo/redo (zundo). Only `project` is tracked by
 * the history; the canvas renders from it and the autosave writes it back.
 * Every action returns a new object: never mutate the document in place.
 */
interface DocumentState {
  project: Project | null;
  /** Opens a project: replaces the document and clears the history. */
  load: (project: Project) => void;
  unload: () => void;
  setBackgroundMode: (mode: BackgroundMode) => void;
  setBlueprintPattern: (pattern: BlueprintPattern) => void;
  /** Shows or hides the drawn sides of the route on the blueprint. */
  setBlueprintSides: (sides: boolean) => void;
  /** Sets the rock tint and texture of the blueprint; undefined = plain paper. */
  setBlueprintRock: (rock: RockKind | undefined) => void;
  /** Sets a new photo and shows it. The box takes the photo ratio while the project is empty. */
  setPhoto: (photo: Omit<PhotoSource, 'adjust'> & { adjust?: PhotoAdjustments }) => void;
  setPhotoAdjust: (patch: Partial<PhotoAdjustments>) => void;
  /** Applies a pure edit from model/edit.ts (nodes, markers, layers, numbering). */
  edit: (fn: (p: Project) => Project) => void;
}

export const HISTORY_LIMIT = 100;

/** True when no beta has nodes or markers: the box ratio can still change safely. */
export function isEmptyProject(p: Project): boolean {
  return p.betas.every((b) => b.nodes.length === 0 && b.markers.length === 0);
}

export const useDocument = create<DocumentState>()(
  temporal(
    (set) => {
      const update = (fn: (p: Project) => Project) =>
        set((s) => {
          if (!s.project) return s;
          const next = fn(s.project);
          return next === s.project ? s : { project: next };
        });

      return {
        project: null,
        load: (project) => {
          useDocument.temporal.getState().pause();
          set({ project });
          useDocument.temporal.getState().resume();
          useDocument.temporal.getState().clear();
        },
        unload: () => {
          useDocument.temporal.getState().pause();
          set({ project: null });
          useDocument.temporal.getState().resume();
          useDocument.temporal.getState().clear();
        },
        setBackgroundMode: (mode) =>
          update((p) => {
            if (p.background.mode === mode || (mode === 'photo' && !p.background.photo)) return p;
            return { ...p, background: { ...p.background, mode } };
          }),
        setBlueprintPattern: (pattern) =>
          update((p) =>
            p.background.blueprint.pattern === pattern
              ? p
              : { ...p, background: { ...p.background, blueprint: { ...p.background.blueprint, pattern } } },
          ),
        setBlueprintSides: (sides) =>
          update((p) =>
            p.background.blueprint.sides === sides
              ? p
              : { ...p, background: { ...p.background, blueprint: { ...p.background.blueprint, sides } } },
          ),
        setBlueprintRock: (rock) =>
          update((p) => {
            if (p.background.blueprint.rock === rock) return p;
            const { rock: _old, ...blueprint } = p.background.blueprint;
            return { ...p, background: { ...p.background, blueprint: rock ? { ...blueprint, rock } : blueprint } };
          }),
        setPhoto: ({ adjust, ...photo }) =>
          update((p) => {
            const keep = adjust ?? p.background.photo?.adjust;
            const nextAdjust = keep ?? { grayscale: true, contrast: 30, brightness: 0 };
            return {
              ...p,
              background: {
                ...p.background,
                mode: 'photo',
                aspectRatio: isEmptyProject(p) ? photo.width / photo.height : p.background.aspectRatio,
                photo: { ...photo, adjust: nextAdjust },
              },
            };
          }),
        edit: (fn) => update(fn),
        setPhotoAdjust: (patch) =>
          update((p) => {
            const photo = p.background.photo;
            if (!photo) return p;
            return { ...p, background: { ...p.background, photo: { ...photo, adjust: { ...photo.adjust, ...patch } } } };
          }),
      };
    },
    {
      partialize: (s) => ({ project: s.project }),
      equality: (a, b) => a.project === b.project,
      limit: HISTORY_LIMIT,
    },
  ),
);

let batchStart: Project | null | undefined;

/**
 * Groups many updates (a slider drag, later a node drag) into one undo step:
 * history is paused between begin and end, then the starting state is pushed once.
 */
export function beginBatch(): void {
  if (batchStart !== undefined) return;
  batchStart = useDocument.getState().project;
  useDocument.temporal.getState().pause();
}

export function endBatch(): void {
  if (batchStart === undefined) return;
  const start = batchStart;
  batchStart = undefined;
  const temporalStore = useDocument.temporal;
  temporalStore.getState().resume();
  if (start && useDocument.getState().project !== start) {
    temporalStore.setState((s) => ({
      pastStates: [...s.pastStates, { project: start }].slice(-HISTORY_LIMIT),
      futureStates: [],
    }));
  }
}

/** Ends a batch by restoring the state it started from, with no undo step. */
export function cancelBatch(): void {
  if (batchStart === undefined) return;
  const start = batchStart;
  batchStart = undefined;
  if (start) useDocument.setState({ project: start });
  useDocument.temporal.getState().resume();
}

export const undo = () => useDocument.temporal.getState().undo();
export const redo = () => useDocument.temporal.getState().redo();
