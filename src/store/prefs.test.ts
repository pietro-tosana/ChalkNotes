// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, drawingLook, getPrefs, resetPrefsForTests, sanitizePrefs, setPrefs, sideColor, LIMB_HEX } from './prefs';

describe('prefs', () => {
  beforeEach(() => resetPrefsForTests());

  it('falls back to the defaults for missing or broken values', () => {
    expect(sanitizePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ themeMode: 'neon', arrows: 'yes', left: 'gold', right: 42 })).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ themeMode: 'dark', arrows: true, left: 'green', right: 'pink' })).toEqual({
      themeMode: 'dark',
      theme: 'dark',
      arrows: true,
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
    setPrefs({ themeMode: 'dark', arrows: true });
    expect(getPrefs()).toMatchObject({ themeMode: 'dark', theme: 'dark', arrows: true });
  });

  it('follows the phone until a theme is picked by hand', () => {
    expect(sanitizePrefs(null, 'dark')).toMatchObject({ themeMode: 'auto', theme: 'dark' });
    expect(sanitizePrefs(null, 'light')).toMatchObject({ themeMode: 'auto', theme: 'light' });
    expect(sanitizePrefs({ themeMode: 'light' }, 'dark').theme).toBe('light');
    expect(sanitizePrefs({ themeMode: 'dark' }, 'light').theme).toBe('dark');
    // A stored `theme` is only what was on screen then.
    expect(sanitizePrefs({ themeMode: 'auto', theme: 'light' }, 'dark').theme).toBe('dark');
  });

  it('moves the old defaults of Beta 4 to the new ones and keeps what was picked', () => {
    const beta4 = { theme: 'light', arrows: true, left: 'green', right: 'pink' };
    expect(sanitizePrefs(beta4, 'dark')).toEqual({ themeMode: 'auto', theme: 'dark', arrows: false, left: 'green', right: 'pink' });
    expect(sanitizePrefs({ ...beta4, theme: 'dark' }, 'light')).toMatchObject({ themeMode: 'dark', theme: 'dark' });
  });

  it('names what the previews are drawn with', () => {
    const before = drawingLook();
    setPrefs({ arrows: true });
    expect(drawingLook()).not.toBe(before);
  });
});
