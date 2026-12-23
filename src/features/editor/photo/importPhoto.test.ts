// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { centerSquare, fitWithin } from './importPhoto';

describe('fitWithin', () => {
  it('caps the long side and keeps the ratio', () => {
    expect(fitWithin({ width: 4032, height: 3024 })).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin({ width: 3024, height: 4032 })).toEqual({ width: 1536, height: 2048 });
  });
  it('never upscales', () => {
    expect(fitWithin({ width: 800, height: 600 })).toEqual({ width: 800, height: 600 });
  });
});

describe('centerSquare', () => {
  it('takes the middle of a landscape or portrait photo', () => {
    expect(centerSquare({ width: 4032, height: 3024 })).toEqual({ x: 504, y: 0, side: 3024 });
    expect(centerSquare({ width: 3000, height: 4001 })).toEqual({ x: 0, y: 501, side: 3000 });
  });
  it('keeps a square as it is', () => {
    expect(centerSquare({ width: 500, height: 500 })).toEqual({ x: 0, y: 0, side: 500 });
  });
});
