import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, LIMB_HEX, LIMB_HEX_DARK } from '../../../store/prefs';
import { canvasPalette } from './palette';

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
