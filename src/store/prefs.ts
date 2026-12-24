// SPDX-License-Identifier: AGPL-3.0-only
import { useSyncExternalStore } from 'react';
import { LIMB_PALETTE, type LimbColorName, type LimbColors } from '../model/types';

export { LIMB_PALETTE, type LimbColorName };

/**
 * Device preferences chosen in Profile › Settings: theme, arrows between moves, hand colours.
 * Like the language they live in localStorage (read synchronously, so the first paint is already
 * right), and they are never part of a project or of the export.
 */
export type Theme = 'light' | 'dark';

/** What the climber picks: a fixed theme, or 'auto' = the light or dark setting of the phone. */
export type ThemeMode = 'auto' | Theme;
export const THEME_MODES: readonly ThemeMode[] = ['auto', 'light', 'dark'];

export const LIMB_HEX: Record<LimbColorName, string> = {
  blue: '#1f5fbf',
  orange: '#e8731a',
  green: '#1f8a4c',
  purple: '#7a3fb8',
  red: '#c8322b',
  teal: '#0e8a8a',
  pink: '#d63f86',
};

/** The same colours lifted for the dark sheet and the dark UI, so they keep their contrast. */
export const LIMB_HEX_DARK: Record<LimbColorName, string> = {
  blue: '#5b93ec',
  orange: '#f08c3e',
  green: '#45b574',
  purple: '#a77ee3',
  red: '#ea5f55',
  teal: '#2db5b5',
  pink: '#ec6ea9',
};

export interface Prefs {
  themeMode: ThemeMode;
  /** The theme on screen: derived from `themeMode` and the phone's setting, never set directly. */
  theme: Theme;
  /** Draw the per-limb arrows between one move and the next. */
  arrows: boolean;
  /** Colour of the left side (hand and foot) and of the right side. Always different. */
  left: LimbColorName;
  right: LimbColorName;
}

export const DEFAULT_PREFS: Prefs = { themeMode: 'auto', theme: 'light', arrows: false, left: 'blue', right: 'orange' };

const STORAGE_KEY = 'chalknotes:prefs';

const isColor = (v: unknown): v is LimbColorName => typeof v === 'string' && (LIMB_PALETTE as readonly string[]).includes(v);

const DARK_QUERY = '(prefers-color-scheme: dark)';
const systemTheme = (): Theme => (globalThis.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light');

/**
 * Whatever is stored, a valid Prefs: unknown or broken values fall back to the defaults.
 * Up to Beta 4 there was no `themeMode`, and changing any preference stored them all: there a light
 * theme and visible arrows were just the old defaults, not a choice, so they take the new ones.
 */
export function sanitizePrefs(raw: unknown, system: Theme = systemTheme()): Prefs {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const left = isColor(r.left) ? r.left : DEFAULT_PREFS.left;
  let right = isColor(r.right) ? r.right : DEFAULT_PREFS.right;
  if (right === left) right = left === DEFAULT_PREFS.right ? DEFAULT_PREFS.left : DEFAULT_PREFS.right;
  const beta4 = r.themeMode === undefined;
  const themeMode = beta4 ? (r.theme === 'dark' ? 'dark' : 'auto') : (THEME_MODES.find((m) => m === r.themeMode) ?? 'auto');
  return {
    themeMode,
    theme: themeMode === 'auto' ? system : themeMode,
    arrows: !beta4 && typeof r.arrows === 'boolean' ? r.arrows : DEFAULT_PREFS.arrows,
    left,
    right,
  };
}

function readStored(): Prefs {
  try {
    const v = globalThis.localStorage?.getItem(STORAGE_KEY);
    return sanitizePrefs(v ? JSON.parse(v) : null);
  } catch {
    return sanitizePrefs(null);
  }
}

let current: Prefs = readStored();
const listeners = new Set<() => void>();

export function getPrefs(): Prefs {
  return current;
}

/**
 * Changes some preferences. Picking for one hand the colour of the other swaps them, so the two
 * sides never look the same.
 */
export function setPrefs(patch: Partial<Omit<Prefs, 'theme'>>): void {
  const next = { ...current, ...patch };
  if (patch.left && patch.left === current.right) next.right = current.left;
  if (patch.right && patch.right === current.left) next.left = current.right;
  const clean = sanitizePrefs(next);
  if (JSON.stringify(clean) === JSON.stringify(current)) return;
  current = clean;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Private mode or storage full: the choice lasts for this visit only.
  }
  applyPrefs();
  listeners.forEach((l) => l());
}

/** Follows the phone when it goes light or dark while the app is open (e.g. at sunset). */
export function watchSystemTheme(): void {
  globalThis.matchMedia?.(DARK_QUERY).addEventListener?.('change', () => {
    const next = sanitizePrefs(current);
    if (next.theme === current.theme) return;
    current = next;
    applyPrefs();
    listeners.forEach((l) => l());
  });
}

/** Everything the library previews are drawn with: another value means they must be redrawn. */
export const drawingLook = (p: Prefs = current): string => [p.theme, p.arrows ? 'arrows' : 'plain', p.left, p.right].join(' ');

/** The colour of a side, for the canvas (Konva needs real colours, not CSS variables). */
export function sideColor(side: 'left' | 'right', colors: LimbColors = current): string {
  return (current.theme === 'dark' ? LIMB_HEX_DARK : LIMB_HEX)[colors[side]];
}

/** The device default colours of the two sides (Profile › Settings). */
export const defaultLimbColors = (prefs: Prefs = current): LimbColors => ({ left: prefs.left, right: prefs.right });

/** The colours of a route: its own if it has them, else the device defaults. */
export const routeLimbColors = (p: { limbColors?: LimbColors }, prefs: Prefs = current): LimbColors =>
  p.limbColors ?? defaultLimbColors(prefs);

/** Puts the theme and the hand colours on <html>: CSS reads them through variables. */
export function applyPrefs(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = current.theme;
  root.style.setProperty('--color-limb-l', sideColor('left'));
  root.style.setProperty('--color-limb-r', sideColor('right'));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', current.theme === 'dark' ? '#1c1a17' : '#f4ecd9');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-renders the caller when a preference changes. */
export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs, getPrefs);
}

/** Test helper: forget the stored preferences. */
export function resetPrefsForTests(): void {
  current = DEFAULT_PREFS;
}
