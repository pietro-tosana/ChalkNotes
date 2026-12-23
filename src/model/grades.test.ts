// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { fitsScale, FONT_GRADES, FRENCH_GRADES } from './grades';

describe('grade scales', () => {
  it('French: letters from 4, plus from 6a', () => {
    expect(FRENCH_GRADES.slice(0, 8)).toEqual(['3', '4a', '4b', '4c', '5a', '5b', '5c', '6a']);
    expect(FRENCH_GRADES).toContain('7b+');
    expect(FRENCH_GRADES).not.toContain('5c+');
    expect(FRENCH_GRADES.at(-1)).toBe('9c+');
  });

  it('Fontainebleau: capital letters, plus everywhere from 4', () => {
    expect(FONT_GRADES.slice(0, 7)).toEqual(['3', '4', '4+', '5', '5+', '6A', '6A+']);
    expect(FONT_GRADES).toContain('8C+');
    expect(FONT_GRADES.at(-1)).toBe('9A');
  });

  it('checks a grade against the scale of the style', () => {
    expect(fitsScale('7b+', 'lead')).toBe(true);
    expect(fitsScale('7b+', 'boulder')).toBe(false);
    expect(fitsScale('7B+', 'boulder')).toBe(true);
    expect(fitsScale(undefined, 'boulder')).toBe(true);
  });
});
