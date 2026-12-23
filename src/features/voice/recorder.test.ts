// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { clock, pickMimeType } from './recorder';

describe('recorder', () => {
  it('prefers MP4/AAC, then WebM/Opus, and tolerates a throwing check', () => {
    expect(pickMimeType(() => true)).toBe('audio/mp4;codecs=mp4a.40.2');
    expect(pickMimeType((t) => t.startsWith('audio/webm'))).toBe('audio/webm;codecs=opus');
    expect(pickMimeType(() => false)).toBeUndefined();
    expect(
      pickMimeType(() => {
        throw new Error('nope');
      }),
    ).toBeUndefined();
  });

  it('writes durations as m:ss', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(65_400)).toBe('1:05');
    expect(clock(-5)).toBe('0:00');
  });
});
