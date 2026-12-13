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
  /** Border of the fall badge: black and yellow, unlike any hand colour or other marker. */
  fallRing: string;
  /** The two sides' colours. */
  left: string;
  right: string;
}

/** The crux (a key) takes the rust of the design: the fall marker has its own black and yellow. */
const LIGHT_BASE = {
  paper: '#fdfaf2',
  minor: '#dbe3ee',
  major: '#a9bcd6',
  frame: '#1f2a3c',
  rock: '#2b2620',
  hatch: '#b8ae9c',
  ink: '#1f2a3c',
  veil: '#fdfaf299',
  markerFill: { clip: '#fdfaf2', rest: '#fdfaf2', breath: '#dbe8f7', fall: '#16191f', crux: '#b5532a', note: '#f1d27a' },
  markerInk: { clip: '#1f2a3c', rest: '#1f2a3c', breath: '#1f2a3c', fall: '#ffd43b', crux: '#ffffff', note: '#1f2a3c' },
  fallRing: '#16191f',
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
  markerFill: { clip: '#2b333d', rest: '#2b333d', breath: '#28405e', fall: '#0e1014', crux: '#d0683c', note: '#f1d27a' },
  markerInk: { clip: '#ece6db', rest: '#ece6db', breath: '#ece6db', fall: '#ffd43b', crux: '#ffffff', note: '#1f2a3c' },
  fallRing: '#ffd43b',
} as const;

/** `colors`: the route's own side colours (`Project.limbColors`); missing = the device defaults. */
export function canvasPalette(theme: Theme = getPrefs().theme, prefs: Prefs = getPrefs(), colors?: LimbColors): CanvasPalette {
  const dark = theme === 'dark';
  const hex = dark ? LIMB_HEX_DARK : LIMB_HEX;
  const { left, right } = colors ?? prefs;
  return { ...(dark ? DARK_BASE : LIGHT_BASE), left: hex[left], right: hex[right] };
}
