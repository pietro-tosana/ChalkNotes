import { beforeEach, describe, expect, it } from 'vitest';
import { getOnboarding, markSamplesOffered, markTourSeen, resetOnboardingForTests, resetTours, sanitizeOnboarding, tourSeen } from './onboarding';

beforeEach(() => resetOnboardingForTests());

describe('onboarding', () => {
  it('remembers the tours seen and forgets them on reset, keeping the samples flag', () => {
    expect(tourSeen('home')).toBe(false);
    markTourSeen('home');
    markTourSeen('home');
    markSamplesOffered();
    expect(getOnboarding()).toEqual({ samples: true, seen: ['home'] });
    resetTours();
    expect(getOnboarding()).toEqual({ samples: true, seen: [] });
  });

  it('accepts only known tours from storage', () => {
    expect(sanitizeOnboarding({ samples: true, seen: ['home', 'nope', 'home', 3] })).toEqual({ samples: true, seen: ['home'] });
    expect(sanitizeOnboarding('broken')).toEqual({ samples: false, seen: [] });
  });
});
