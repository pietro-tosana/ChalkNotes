import { create } from 'zustand';
import type { MarkerKind } from '../model/edit';
import type { Viewport } from '../model/geometry';
import type { ID, Limb } from '../model/types';

/** What a tap on an empty spot places. */
export type Tool = { type: 'node'; limb: Limb } | { type: 'marker'; kind: MarkerKind };
export type Selection = { type: 'node' | 'marker'; id: ID };

/** Transient editor state: never part of the document, never in the undo history. */
interface UiState {
  /** Last committed stage transform (gestures write the stage directly while running). */
  viewport: Viewport | null;
  /** Bumped to ask the canvas to show the whole box. */
  fitRequest: number;
  saveError: boolean;
  tool: Tool | null;
  selection: Selection | null;
  /** One-shot: the next node shares the last move number (hand and foot together). */
  sameMove: boolean;
  setViewport: (v: Viewport | null) => void;
  requestFit: () => void;
  setSaveError: (v: boolean) => void;
  setTool: (tool: Tool | null) => void;
  select: (s: Selection | null) => void;
  setSameMove: (v: boolean) => void;
  reset: () => void;
}

export const sameTool = (a: Tool | null, b: Tool | null) =>
  !!a && !!b && (a.type === 'node' ? b.type === 'node' && a.limb === b.limb : b.type === 'marker' && a.kind === b.kind);

export const useUi = create<UiState>()((set) => ({
  viewport: null,
  fitRequest: 0,
  saveError: false,
  tool: null,
  selection: null,
  sameMove: false,
  setViewport: (viewport) => set({ viewport }),
  requestFit: () => set((s) => ({ fitRequest: s.fitRequest + 1 })),
  setSaveError: (saveError) => set({ saveError }),
  setTool: (tool) => set({ tool }),
  select: (selection) => set({ selection }),
  setSameMove: (sameMove) => set({ sameMove }),
  reset: () => set({ viewport: null, saveError: false, tool: null, selection: null, sameMove: false }),
}));
