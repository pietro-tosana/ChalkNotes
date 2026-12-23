// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, LIMB_HEX, LIMB_HEX_DARK } from '../../../store/prefs';
import { canvasPalette, rockOf, ROCK_PAPER } from './palette';

describe('canvasPalette', () => {
  it('is a light sheet with the chosen hand colours', () => {
    const pal = canvasPalette('light', { ...DEFAULT_PREFS, left: 'green', right: 'pink' });
    expect(pal.paper).toBe('#fdfaf2');
    expect([pal.left, pal.right]).toEqual([LIMB_HEX.green, LIMB_HEX.pink]);
  });

  it('is a night blueprint in dark mode, with light ink and lifted hand colours', () => {
    const pal = canvasPalette('dark', DEFAULT_PREFS);
    expect(pal.paper).not.toBe('#fdfaf2');
    expect(pal.ink).not.toBe(canvasPalette('light', DEFAULT_PREFS).ink);
    expect([pal.left, pal.right]).toEqual([LIMB_HEX_DARK.blue, LIMB_HEX_DARK.orange]);
  });

  it("uses the route's own colours over the device ones", () => {
    const pal = canvasPalette('light', DEFAULT_PREFS, { left: 'teal', right: 'red' });
    expect([pal.left, pal.right]).toEqual([LIMB_HEX.teal, LIMB_HEX.red]);
  });
});

describe('canvasPalette with a rock', () => {
  it('tints the paper and the halos, light and dark, and leaves the rest alone', () => {
    const plain = canvasPalette('light', DEFAULT_PREFS);
    const red = canvasPalette('light', DEFAULT_PREFS, undefined, 'limestoneRed');
    expect(red.paper).toBe(ROCK_PAPER.limestoneRed.light);
    expect(red.veil.startsWith(red.paper)).toBe(true);
    expect(red.ink).toBe(plain.ink);
    expect(red.markerFill).toEqual(plain.markerFill);
    expect(canvasPalette('dark', DEFAULT_PREFS, undefined, 'granite').paper).toBe(ROCK_PAPER.granite.dark);
  });

  it('keeps the texture faint', () => {
    for (const theme of ['light', 'dark'] as const) {
      const pal = canvasPalette(theme, DEFAULT_PREFS, undefined, 'gneiss');
      expect(pal.textureOpacity).toBeGreaterThanOrEqual(0.05);
      expect(pal.textureOpacity).toBeLessThanOrEqual(0.12);
      expect(pal.streakOpacity).toBeLessThanOrEqual(0.22);
    }
  });

  it('shows the rock only on the blueprint', () => {
    const blueprint = { pattern: 'grid', cellSize: 0.05, sides: true, rock: 'granite' } as const;
    expect(rockOf({ mode: 'blueprint', blueprint })).toBe('granite');
    expect(rockOf({ mode: 'photo', blueprint })).toBeUndefined();
  });
});
