import type { LimbColors, Marker } from '../../../model/types';
import { getPrefs, LIMB_HEX, LIMB_HEX_DARK, type Prefs, type Theme } from '../../../store/prefs';

/**
 * Colours of the wall sheet. Light: cream graph paper and dark ink. Dark (night mode): a slate
 * "night blueprint" with pale ruling and light ink, and the hand colours lifted so they still
 * stand out. The theme follows Profile › Settings; the shared PNG export always uses the light sheet.
 */
export interface CanvasPalette {
  /** Sheet background, and the halo behind symbols and numbers. */
  paper: string;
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
}

/**
 * Falls are a plain red badge; the crux (a key) is signal yellow with dark ink so it is seen
 * at a glance, far from the fall's red. Rests are sage green (recover), breathing pale blue,
 * the anchor at the top an inverted ink badge; clips and notes are plain paper, so no other
 * badge is yellow.
 */
const LIGHT_BASE = {
  paper: '#fdfaf2',
  minor: '#dbe3ee',
  major: '#a9bcd6',
  frame: '#1f2a3c',
  rock: '#2b2620',
  hatch: '#b8ae9c',
  ink: '#1f2a3c',
  veil: '#fdfaf299',
  markerFill: { clip: '#fdfaf2', rest: '#c9e3cf', breath: '#dbe8f7', anchor: '#1f2a3c', fall: '#d1242f', crux: '#ffc61a', note: '#fdfaf2' },
  markerInk: { clip: '#1f2a3c', rest: '#1f4a33', breath: '#1f2a3c', anchor: '#fdfaf2', fall: '#ffffff', crux: '#1f2a3c', note: '#1f2a3c' },
} as const;

const DARK_BASE = {
  paper: '#1d232b',
  minor: '#2a3440',
  major: '#3d4c5f',
  frame: '#a3b3c6',
  rock: '#d9d2c4',
  hatch: '#4b5158',
  ink: '#ece6db',
  veil: '#1d232b99',
  markerFill: { clip: '#2b333d', rest: '#2f5a44', breath: '#28405e', anchor: '#ece6db', fall: '#e5484d', crux: '#ffcc33', note: '#2b333d' },
  markerInk: { clip: '#ece6db', rest: '#e3f1e6', breath: '#ece6db', anchor: '#1d232b', fall: '#ffffff', crux: '#1d232b', note: '#ece6db' },
} as const;

/** `colors`: the route's own side colours (`Project.limbColors`); missing = the device defaults. */
export function canvasPalette(theme: Theme = getPrefs().theme, prefs: Prefs = getPrefs(), colors?: LimbColors): CanvasPalette {
  const dark = theme === 'dark';
  const hex = dark ? LIMB_HEX_DARK : LIMB_HEX;
  const { left, right } = colors ?? prefs;
  return { ...(dark ? DARK_BASE : LIGHT_BASE), left: hex[left], right: hex[right] };
}
