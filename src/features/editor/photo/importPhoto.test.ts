import { describe, expect, it } from 'vitest';
import { fitWithin } from './importPhoto';

describe('fitWithin', () => {
  it('caps the long side and keeps the ratio', () => {
    expect(fitWithin({ width: 4032, height: 3024 })).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin({ width: 3024, height: 4032 })).toEqual({ width: 1536, height: 2048 });
  });
  it('never upscales', () => {
    expect(fitWithin({ width: 800, height: 600 })).toEqual({ width: 800, height: 600 });
  });
});
