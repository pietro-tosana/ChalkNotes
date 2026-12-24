// SPDX-License-Identifier: AGPL-3.0-only
import { flipTo } from '../../app/flip';
import { navigate } from '../../app/router';
import type { Autosave } from '../../store/autosave';

/** The open editor's autosave, so leaving it from anywhere writes pending edits first. */
export const editorSession: { autosave: Autosave | null } = { autosave: null };

export async function flushPending() {
  await editorSession.autosave?.flush();
}

/** Writes any pending change before leaving the editor. */
export async function leave() {
  await flushPending();
  navigate.back();
}

/** Turns the sheet to the diary. That page edits the stored project: write pending changes first. */
export async function openJournal(projectId: string) {
  await flushPending();
  flipTo('diary', () => navigate.journal(projectId));
}
