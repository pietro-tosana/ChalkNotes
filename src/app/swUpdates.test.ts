// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { MIN_CHECK_GAP_MS, shouldCheck } from './swUpdates';

describe('shouldCheck', () => {
  it('asks for a new version once the minimum gap has passed', () => {
    expect(shouldCheck(MIN_CHECK_GAP_MS, 0, true)).toBe(true);
    expect(shouldCheck(10 * MIN_CHECK_GAP_MS, 0, true)).toBe(true);
  });
  it('does not ask again right after a check', () => {
    expect(shouldCheck(MIN_CHECK_GAP_MS - 1, 0, true)).toBe(false);
  });
  it('does not ask offline', () => {
    expect(shouldCheck(10 * MIN_CHECK_GAP_MS, 0, false)).toBe(false);
  });
});
