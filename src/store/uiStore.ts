import { create } from 'zustand';
import type { MarkerKind } from '../model/edit';
import type { Viewport } from '../model/geometry';
import type { PlaybackSpeed } from '../model/playback';
import type { ID, Limb } from '../model/types';

/** What a tap on an empty spot places. */
export type Tool = { type: 'node'; limb: Limb } | { type: 'marker'; kind: MarkerKind };
export type Selection = { type: 'node' | 'marker'; id: ID };

/**
 * Attempt-log mode: the editor becomes a quick logger. 'pick' waits for a tap on
 * the hold the climber fell from; 'details' shows the fall sheet (reason, note).
 */
export type Diary = { step: 'idle' } | { step: 'pick' } | { step: 'details'; nodeId?: ID };

/** Playback mode: the editor shows the sequence step by step and edits are off. */
export interface Playback {
  /** Index into playbackSteps(beta). */
  index: number;
  playing: boolean;
}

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
  playback: Playback | null;
  diary: Diary | null;
  /** Kept when playback stops, for the next one. */
  speed: PlaybackSpeed;
  /** The row of secondary tools (markers, layers, background) above the limbs. */
  toolsOpen: boolean;
  /** Bottom bar folded away to a floating button (a preference kept in uiState). */
  barHidden: boolean;
  setToolsOpen: (v: boolean) => void;
  setBarHidden: (v: boolean) => void;
  setViewport: (v: Viewport | null) => void;
  requestFit: () => void;
  setSaveError: (v: boolean) => void;
  setTool: (tool: Tool | null) => void;
  select: (s: Selection | null) => void;
  setSameMove: (v: boolean) => void;
  /** Enters playback from the first step (clears tool and selection), or leaves it with null. */
  startPlayback: () => void;
  stopPlayback: () => void;
  setPlayback: (p: Playback) => void;
  setSpeed: (s: PlaybackSpeed) => void;
  /** Enters the attempt log (leaves playback, clears tool and selection), or leaves it with null. */
  setDiary: (d: Diary | null) => void;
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
  playback: null,
  diary: null,
  speed: 'normal',
  toolsOpen: false,
  barHidden: false,
  setToolsOpen: (toolsOpen) => set({ toolsOpen }),
  setBarHidden: (barHidden) => set({ barHidden }),
  setViewport: (viewport) => set({ viewport }),
  requestFit: () => set((s) => ({ fitRequest: s.fitRequest + 1 })),
  setSaveError: (saveError) => set({ saveError }),
  setTool: (tool) => set({ tool }),
  select: (selection) => set({ selection }),
  setSameMove: (sameMove) => set({ sameMove }),
  startPlayback: () =>
    set({ playback: { index: 0, playing: true }, diary: null, tool: null, selection: null, sameMove: false }),
  stopPlayback: () => set({ playback: null }),
  setPlayback: (playback) => set({ playback }),
  setSpeed: (speed) => set({ speed }),
  setDiary: (diary) =>
    set((s) =>
      diary && !s.diary
        ? { diary, playback: null, tool: null, selection: null, sameMove: false }
        : { diary, selection: diary?.step === 'details' && diary.nodeId ? { type: 'node', id: diary.nodeId } : null },
    ),
  reset: () =>
    set({
      viewport: null,
      saveError: false,
      tool: null,
      selection: null,
      sameMove: false,
      playback: null,
      diary: null,
      toolsOpen: false,
    }),
}));
