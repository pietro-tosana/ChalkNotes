import { describe, expect, it } from 'vitest';
import { parseHash } from './router';

describe('parseHash', () => {
  it('maps hashes to routes', () => {
    expect(parseHash('')).toEqual({ name: 'library' });
    expect(parseHash('#/')).toEqual({ name: 'library' });
    expect(parseHash('#/p/abc-123')).toEqual({ name: 'editor', projectId: 'abc-123' });
    expect(parseHash('#/p/')).toEqual({ name: 'library' });
  });
});
