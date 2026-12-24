// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it } from 'vitest';
import {
  fromStorage,
  getOnboarding,
  LATEST_NEWS,
  markNewsSeen,
  markSamplesOffered,
  markTourSeen,
  newsPending,
  resetOnboardingForTests,
  resetTours,
  sanitizeOnboarding,
  tourSeen,
} from './onboarding';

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

  it('shows the news once to a device that knew an earlier release, never to a new one', () => {
    // A new device: the tours explain everything, no news.
    expect(newsPending(fromStorage(null))).toBe(false);
    // A tester of an earlier release: the news is pending until it is closed.
    const earlier = fromStorage(JSON.stringify({ samples: true, offered: ['burden'], seen: ['home'] }));
    expect(newsPending(earlier)).toBe(true);
    resetOnboardingForTests(earlier);
    markNewsSeen();
    expect(newsPending()).toBe(false);
    expect(getOnboarding()).toEqual({ samples: true, offered: ['burden'], seen: ['home'], news: LATEST_NEWS });
    // Kept across starts; an older news id counts as not seen.
    expect(newsPending(fromStorage(JSON.stringify(getOnboarding())))).toBe(false);
    expect(newsPending(fromStorage(JSON.stringify({ samples: true, seen: [], news: 'beta-3' })))).toBe(true);
    expect(sanitizeOnboarding({ samples: true, seen: [], news: 4 }).news).toBeUndefined();
  });
});
