// SPDX-License-Identifier: AGPL-3.0-only
import type { LimbColors, Marker, RockKind } from '../../../model/types';
import { getPrefs, LIMB_HEX, LIMB_HEX_DARK, type Prefs, type Theme } from '../../../store/prefs';

/** The light on what is played, shown or referred to; and the dot of an item with a note. */
export const GLOW = '#e8b93a';
export const NOTE_DOT = '#e8b93a';

/**
 * Colours of the wall sheet. Light: cream graph paper and dark ink. Dark (night mode): a slate
 * "night blueprint" with pale ruling and light ink, and the hand colours lifted so they still
 * stand out. The theme follows Profile › Settings; the shared PNG export always uses the light sheet.
 */
export interface CanvasPalette {
  /** Sheet background, and the halo behind symbols and numbers. */
  paper: string;
  /** The column of the route line: the panel colour of the bars around the wall. */
  panel: string;
  minor: string;
  major: string;
  frame: string;
  /** Sides of the route: rock outline and its hatching. */
  rock: string;
  hatch: string;
  /** Outlines, number text on feet, selection rings. */
  ink: string;
  /** Translucent fill inside a selection ring. */
  veil: string;
  markerFill: Record<Marker['kind'], string>;
  markerInk: Record<Marker['kind'], string>;
  /** The two sides' colours. */
  left: string;
  right: string;
  /** Rock texture on the blueprint (`rockTexture`): its ink and how faint it is drawn. */
  texture: string;
  textureOpacity: number;
  /** The blue-grey bands of a yellow wall (Céüse), a bit stronger than the texture. */
  streak: string;
  streakOpacity: number;
}

/**
 * Falls are a plain red badge; the crux (a key) is signal yellow with dark ink so it is seen
 * at a glance, far from the fall's red. Rests are sage green (recover), breathing pale blue,
 * the anchor at the top an inverted ink badge; clips and notes are plain paper, so no other
 * badge is yellow.
 */
const LIGHT_BASE = {
  paper: '#fdfaf2',
  panel: '#fffdf8',
  minor: '#dbe3ee',
  major: '#a9bcd6',
  frame: '#1f2a3c',
  rock: '#2b2620',
  hatch: '#b8ae9c',
  ink: '#1f2a3c',
  veil: '#fdfaf299',
  markerFill: { clip: '#fdfaf2', rest: '#c9e3cf', breath: '#dbe8f7', anchor: '#1f2a3c', fall: '#d1242f', crux: '#ffc61a', note: '#fdfaf2' },
  markerInk: { clip: '#1f2a3c', rest: '#1f4a33', breath: '#1f2a3c', anchor: '#fdfaf2', fall: '#ffffff', crux: '#1f2a3c', note: '#1f2a3c' },
  texture: '#2b2620',
  textureOpacity: 0.09,
  streak: '#4a5f8c',
  streakOpacity: 0.13,
} as const;

const DARK_BASE = {
  paper: '#1d232b',
  panel: '#26231f',
  minor: '#2a3440',
  major: '#3d4c5f',
  frame: '#a3b3c6',
  rock: '#d9d2c4',
  hatch: '#4b5158',
  ink: '#ece6db',
  veil: '#1d232b99',
  markerFill: { clip: '#2b333d', rest: '#2f5a44', breath: '#28405e', anchor: '#ece6db', fall: '#e5484d', crux: '#ffcc33', note: '#2b333d' },
  markerInk: { clip: '#ece6db', rest: '#e3f1e6', breath: '#ece6db', anchor: '#1d232b', fall: '#ffffff', crux: '#1d232b', note: '#ece6db' },
  texture: '#ece6db',
  textureOpacity: 0.1,
  streak: '#9db2d6',
  streakOpacity: 0.11,
} as const;

/**
 * Paper tint of each rock (`background.blueprint.rock`), light and night. The tints stay pale (or
 * dark) enough that the ruling, the hand colours and every badge keep their contrast: the rock
 * is a hint, the drawing stays in front.
 */
export const ROCK_PAPER: Record<RockKind, { light: string; dark: string }> = {
  granite: { light: '#f1f0ec', dark: '#22252a' },
  gneiss: { light: '#efebe3', dark: '#26241f' },
  limestone: { light: '#eef0ef', dark: '#1f2629' },
  // Siurana's orange-red, Céüse's warm yellow, Margalef/Montserrat conglomerate's ochre grey.
  limestoneRed: { light: '#fbe1d0', dark: '#302220' },
  limestoneYellow: { light: '#fbefc8', dark: '#2c281d' },
  conglomerate: { light: '#f2e9dc', dark: '#29251f' },
  boulders: { light: '#f4e9d6', dark: '#29241e' },
};

/**
 * `colors`: the route's own side colours (`Project.limbColors`); missing = the device defaults.
 * `rock`: the rock shown on the blueprint (`rockOf`), which tints the paper and so the halos
 * behind symbols and numbers.
 */
export function canvasPalette(
  theme: Theme = getPrefs().theme,
  prefs: Prefs = getPrefs(),
  colors?: LimbColors,
  rock?: RockKind,
): CanvasPalette {
  const dark = theme === 'dark';
  const hex = dark ? LIMB_HEX_DARK : LIMB_HEX;
  const { left, right } = colors ?? prefs;
  const base = dark ? DARK_BASE : LIGHT_BASE;
  const paper = rock ? ROCK_PAPER[rock][dark ? 'dark' : 'light'] : base.paper;
  return { ...base, paper, veil: `${paper}99`, left: hex[left], right: hex[right] };
}

/** The rock drawn on the wall: only on the blueprint, a photo is the rock itself. */
export function rockOf(background: { mode: string; blueprint: { rock?: RockKind } }): RockKind | undefined {
  return background.mode === 'blueprint' ? background.blueprint.rock : undefined;
}
