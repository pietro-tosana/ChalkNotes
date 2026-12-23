// SPDX-License-Identifier: AGPL-3.0-only
import type { ClimbStyle } from './types';

/**
 * Grade scales offered by the project form. Routes use the French sport scale,
 * boulders the Fontainebleau scale (capital letters, as written in the topos).
 */

const plusFrom = (letters: readonly string[], numbers: readonly number[], plus: (n: number) => boolean) =>
  numbers.flatMap((n) => letters.flatMap((l) => (plus(n) ? [`${n}${l}`, `${n}${l}+`] : [`${n}${l}`])));

/** 3, 4a … 5c, 6a, 6a+ … 9c, 9c+ */
export const FRENCH_GRADES: readonly string[] = ['3', ...plusFrom(['a', 'b', 'c'], [4, 5, 6, 7, 8, 9], (n) => n >= 6)];

/** 3, 4, 4+, 5, 5+, 6A, 6A+ … 8C+, 9A */
export const FONT_GRADES: readonly string[] = [
  '3',
  '4',
  '4+',
  '5',
  '5+',
  ...plusFrom(['A', 'B', 'C'], [6, 7, 8], () => true),
  '9A',
];

export function gradesFor(style: ClimbStyle): readonly string[] {
  return style === 'boulder' ? FONT_GRADES : FRENCH_GRADES;
}

/** True when the grade belongs to the scale of the style (empty counts: no grade). */
export function fitsScale(grade: string | undefined, style: ClimbStyle): boolean {
  return !grade || gradesFor(style).includes(grade);
}
