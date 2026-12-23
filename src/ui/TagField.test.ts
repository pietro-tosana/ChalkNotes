// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { canonicalTag } from './TagField';

describe('canonicalTag', () => {
  it('reuses the spelling already in use', () => {
    expect(canonicalTag(' arco ', ['Arco', 'Finale'])).toBe('Arco');
    expect(canonicalTag('Val Masino', ['Arco'])).toBe('Val Masino');
    expect(canonicalTag('  ', ['Arco'])).toBe('');
  });
});
