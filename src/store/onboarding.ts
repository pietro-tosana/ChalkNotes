// SPDX-License-Identifier: AGPL-3.0-only
import { useSyncExternalStore } from 'react';

/**
 * First-run help, remembered on this device: whether the example projects were added once, and
 * which screens already showed their short tour. Like the preferences it lives in localStorage
 * (read synchronously, so a tour never flashes on a screen that already had it) and it is never
 * part of a project or of the export.
 */
export const TOURS = ['home', 'projects', 'explore', 'profile', 'editor', 'journal'] as const;

/**
 * The current "What's new" message (`features/news/WhatsNew.tsx`, text under `news` in i18n).
 * Climbers who used an earlier release see it once; to announce a new release, change its text and
 * this id (and the id in tests/e2e/returning-user.json, so the specs do not meet it).
 */
export const LATEST_NEWS = 'beta-4';
export type TourName = (typeof TOURS)[number];

export interface Onboarding {
  /**
   * Beta 2 only: the first examples were offered once (added to an empty library, or skipped
   * because it was not). Superseded by `offered`.
   */
  samples: boolean;
  /** Keys of the example projects already added on this device (`SAMPLE_KEYS`); missing = never recorded. */
  offered?: string[];
  /** Tours finished or skipped. */
  seen: TourName[];
  /** The last "What's new" closed on this device (`LATEST_NEWS`); missing = none. */
  news?: string;
}

const STORAGE_KEY = 'chalknotes:onboarding';
const EMPTY: Onboarding = { samples: false, seen: [] };

const isTour = (v: unknown): v is TourName => typeof v === 'string' && (TOURS as readonly string[]).includes(v);

export function sanitizeOnboarding(raw: unknown): Onboarding {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const seen = Array.isArray(r.seen) ? [...new Set(r.seen.filter(isTour))] : [];
  const offered = Array.isArray(r.offered) ? [...new Set(r.offered.filter((k): k is string => typeof k === 'string'))] : undefined;
  const news = typeof r.news === 'string' ? r.news : undefined;
  return { samples: r.samples === true, seen, ...(offered ? { offered } : {}), ...(news ? { news } : {}) };
}

/**
 * The stored value, or what a new device starts from: the tours, which already show everything,
 * and no "What's new" (it is for climbers who knew an earlier release).
 */
export function fromStorage(stored: string | null): Onboarding {
  return stored ? sanitizeOnboarding(JSON.parse(stored)) : { ...EMPTY, news: LATEST_NEWS };
}

function readStored(): Onboarding {
  try {
    return fromStorage(globalThis.localStorage?.getItem(STORAGE_KEY) ?? null);
  } catch {
    return EMPTY;
  }
}

let current: Onboarding = readStored();
const listeners = new Set<() => void>();

function write(next: Onboarding) {
  current = next;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Private mode or storage full: remembered for this visit only.
  }
  listeners.forEach((l) => l());
}

export function getOnboarding(): Onboarding {
  return current;
}

export const tourSeen = (name: TourName) => current.seen.includes(name);

export function markTourSeen(name: TourName): void {
  if (!tourSeen(name)) write({ ...current, seen: [...current.seen, name] });
}

/** Profile › Help: every screen shows its tour again on the next visit. */
export function resetTours(): void {
  if (current.seen.length > 0) write({ ...current, seen: [] });
}

/** Remembers that these examples were added (or deliberately not), so they are never added twice. */
export function markSamplesOffered(keys: readonly string[]): void {
  const offered = [...new Set([...(current.offered ?? []), ...keys])];
  if (current.samples && current.offered && offered.length === current.offered.length) return;
  write({ ...current, samples: true, offered });
}

/** Whether this device still has to show the current "What's new". */
export const newsPending = (state: Onboarding = current) => state.news !== LATEST_NEWS;

export function markNewsSeen(): void {
  if (newsPending()) write({ ...current, news: LATEST_NEWS });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-renders the caller when a tour or the news is seen, or the tours are reset. */
export function useOnboarding(): Onboarding {
  return useSyncExternalStore(subscribe, getOnboarding, getOnboarding);
}

/** Test helper: forget what was seen, or start from a given state. */
export function resetOnboardingForTests(state: Onboarding = EMPTY): void {
  current = state;
}
