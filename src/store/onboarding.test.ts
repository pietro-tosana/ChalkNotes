// SPDX-License-Identifier: MPL-2.0
import { beforeEach, describe, expect, it } from 'vitest';
import { getOnboarding, markSamplesOffered, markTourSeen, resetOnboardingForTests, resetTours, sanitizeOnboarding, tourSeen } from './onboarding';

beforeEach(() => resetOnboardingForTests());

describe('onboarding', () => {
  it('remembers the tours seen and forgets them on reset, keeping the samples flag', () => {
    expect(tourSeen('home')).toBe(false);
    markTourSeen('home');
    markTourSeen('home');
    markSamplesOffered(['burden']);
    markSamplesOffered(['burden', 'cobra']);
    expect(getOnboarding()).toEqual({ samples: true, seen: ['home'], offered: ['burden', 'cobra'] });
    resetTours();
    expect(getOnboarding()).toEqual({ samples: true, seen: [], offered: ['burden', 'cobra'] });
  });

  it('accepts only known tours from storage', () => {
    expect(sanitizeOnboarding({ samples: true, seen: ['home', 'nope', 'home', 3] })).toEqual({ samples: true, seen: ['home'] });
    expect(sanitizeOnboarding('broken')).toEqual({ samples: false, seen: [] });
    // Beta 2 stored no list: it stays missing, so the next start can tell.
    expect(sanitizeOnboarding({ samples: true, seen: [] }).offered).toBeUndefined();
    expect(sanitizeOnboarding({ samples: true, seen: [], offered: ['cobra', 'cobra', 4] }).offered).toEqual(['cobra']);
  });
});
