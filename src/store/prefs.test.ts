// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, getPrefs, resetPrefsForTests, sanitizePrefs, setPrefs, sideColor, LIMB_HEX } from './prefs';

describe('prefs', () => {
  beforeEach(() => resetPrefsForTests());

  it('falls back to the defaults for missing or broken values', () => {
    expect(sanitizePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ theme: 'neon', arrows: 'yes', left: 'gold', right: 42 })).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ theme: 'dark', arrows: false, left: 'green', right: 'pink' })).toEqual({
      theme: 'dark',
      arrows: false,
      left: 'green',
      right: 'pink',
    });
  });

  it('never keeps the same colour on both sides', () => {
    expect(sanitizePrefs({ left: 'orange', right: 'orange' })).toEqual({ ...DEFAULT_PREFS, left: 'orange', right: 'blue' });
    expect(sanitizePrefs({ left: 'green', right: 'green' })).toEqual({ ...DEFAULT_PREFS, left: 'green', right: 'orange' });
  });

  it('swaps the sides when one takes the colour of the other', () => {
    setPrefs({ left: 'orange' });
    expect(getPrefs()).toMatchObject({ left: 'orange', right: 'blue' });
    setPrefs({ right: 'green' });
    expect(getPrefs()).toMatchObject({ left: 'orange', right: 'green' });
    expect(sideColor('right')).toBe(LIMB_HEX.green);
  });

  it('keeps the theme and the arrows choice', () => {
    setPrefs({ theme: 'dark', arrows: false });
    expect(getPrefs()).toMatchObject({ theme: 'dark', arrows: false });
  });
});
