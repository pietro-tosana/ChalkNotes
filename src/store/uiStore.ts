// SPDX-License-Identifier: AGPL-3.0-only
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
  playback: Playback | null;
  diary: Diary | null;
  /**
   * The section of the sequence on show, picked by sliding along the route line (`sectionAt`):
   * its holds stand out and the others fade. Null = the whole route.
   */
  section: number | null;
  /** Bumped by the ‹ › of the section row, to ask the canvas to bring the section into view. */
  sectionRequest: number;
  /** Kept when playback stops, for the next one. */
  speed: PlaybackSpeed;
  /** The row of secondary tools (markers, layers, background) above the limbs. */
  toolsOpen: boolean;
  /** Bottom bar folded away to a floating button (a preference kept in uiState). */
  barHidden: boolean;
  /**
   * The eye on the wall: hides every hold, arrow and marker to look at the photo underneath.
   * Only while editing: playback and the attempt log always show the drawing.
   */
  drawingsHidden: boolean;
  /**
   * Full screen: only the wall, no header and no bars, to look at it. Pinch and pan still move the
   * view; a tap anywhere brings the bars back. Drops the armed tool and the selection.
   */
  fullscreen: boolean;
  setFullscreen: (v: boolean) => void;
  /** A beta opened from a link: look, tap and play, but nothing can be changed. */
  viewing: boolean;
  setViewing: (v: boolean) => void;
  /** Day the attempt log writes to ("YYYY-MM-DD"); null = today. Back to today when the log closes. */
  diaryDay: string | null;
  setDrawingsHidden: (v: boolean) => void;
  setDiaryDay: (day: string | null) => void;
  setToolsOpen: (v: boolean) => void;
  setBarHidden: (v: boolean) => void;
  setViewport: (v: Viewport | null) => void;
  requestFit: () => void;
  setSaveError: (v: boolean) => void;
  setTool: (tool: Tool | null) => void;
  select: (s: Selection | null) => void;
  /** Enters playback from the first step (clears tool and selection), or leaves it with null. */
  startPlayback: () => void;
  stopPlayback: () => void;
  setPlayback: (p: Playback) => void;
  setSpeed: (s: PlaybackSpeed) => void;
  /** Shows a section (drops the armed tool and the selection), or the whole route with null. */
  setSection: (index: number | null) => void;
  /** Shows a section and moves the wall to it if needed. */
  goToSection: (index: number) => void;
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
  playback: null,
  diary: null,
  section: null,
  sectionRequest: 0,
  speed: 'normal',
  toolsOpen: false,
  barHidden: false,
  drawingsHidden: false,
  fullscreen: false,
  diaryDay: null,
  viewing: false,
  setViewing: (viewing) => set({ viewing }),
  setFullscreen: (fullscreen) => set(fullscreen ? { fullscreen, tool: null, selection: null, section: null } : { fullscreen }),
  // Hiding the drawing drops the armed tool and the selection (nothing to place or drag unseen).
  setDrawingsHidden: (drawingsHidden) => set(drawingsHidden ? { drawingsHidden, tool: null, selection: null, section: null } : { drawingsHidden }),
  setDiaryDay: (diaryDay) => set({ diaryDay }),
  setToolsOpen: (toolsOpen) => set({ toolsOpen }),
  setBarHidden: (barHidden) => set({ barHidden }),
  setViewport: (viewport) => set({ viewport }),
  requestFit: () => set((s) => ({ fitRequest: s.fitRequest + 1 })),
  setSaveError: (saveError) => set({ saveError }),
  // Arming a tool brings the drawing back: what is placed must be seen.
  setTool: (tool) => set(tool ? { tool, drawingsHidden: false, section: null } : { tool }),
  select: (selection) => set(selection ? { selection, section: null } : { selection }),
  startPlayback: () =>
    set({ playback: { index: 0, playing: true }, diary: null, tool: null, selection: null, section: null }),
  stopPlayback: () => set({ playback: null }),
  setPlayback: (playback) => set({ playback }),
  setSpeed: (speed) => set({ speed }),
  goToSection: (section) => set((s) => ({ section, tool: null, selection: null, sectionRequest: s.sectionRequest + 1 })),
  setSection: (section) => set(section === null ? { section } : { section, tool: null, selection: null }),
  setDiary: (diary) =>
    set((s) =>
      diary && !s.diary
        ? { diary, playback: null, tool: null, selection: null, section: null }
        : {
            diary,
            selection: diary?.step === 'details' && diary.nodeId ? { type: 'node', id: diary.nodeId } : null,
            ...(diary ? {} : { diaryDay: null }),
          },
    ),
  reset: () =>
    set({
      viewport: null,
      saveError: false,
      tool: null,
      selection: null,
      playback: null,
      diary: null,
      section: null,
      sectionRequest: 0,
      toolsOpen: false,
      drawingsHidden: false,
      fullscreen: false,
      diaryDay: null,
      viewing: false,
    }),
}));
