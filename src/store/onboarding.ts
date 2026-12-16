// SPDX-License-Identifier: MPL-2.0
import { useSyncExternalStore } from 'react';

/**
 * First-run help, remembered on this device: whether the example projects were added once, and
 * which screens already showed their short tour. Like the preferences it lives in localStorage
 * (read synchronously, so a tour never flashes on a screen that already had it) and it is never
 * part of a project or of the export.
 */
export const TOURS = ['home', 'projects', 'explore', 'profile', 'editor', 'journal'] as const;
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
}

const STORAGE_KEY = 'chalknotes:onboarding';
const EMPTY: Onboarding = { samples: false, seen: [] };

const isTour = (v: unknown): v is TourName => typeof v === 'string' && (TOURS as readonly string[]).includes(v);

export function sanitizeOnboarding(raw: unknown): Onboarding {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const seen = Array.isArray(r.seen) ? [...new Set(r.seen.filter(isTour))] : [];
  const offered = Array.isArray(r.offered) ? [...new Set(r.offered.filter((k): k is string => typeof k === 'string'))] : undefined;
  return { samples: r.samples === true, seen, ...(offered ? { offered } : {}) };
}

function readStored(): Onboarding {
  try {
    const v = globalThis.localStorage?.getItem(STORAGE_KEY);
    return sanitizeOnboarding(v ? JSON.parse(v) : null);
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

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-renders the caller when a tour is seen or the tours are reset. */
export function useOnboarding(): Onboarding {
  return useSyncExternalStore(subscribe, getOnboarding, getOnboarding);
}

/** Test helper: forget what was seen, or start from a given state. */
export function resetOnboardingForTests(state: Onboarding = EMPTY): void {
  current = state;
}
