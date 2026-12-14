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
  /** The example projects were offered once (added, or the library was not empty). */
  samples: boolean;
  /** Tours finished or skipped. */
  seen: TourName[];
}

const STORAGE_KEY = 'chalknotes:onboarding';
const EMPTY: Onboarding = { samples: false, seen: [] };

const isTour = (v: unknown): v is TourName => typeof v === 'string' && (TOURS as readonly string[]).includes(v);

export function sanitizeOnboarding(raw: unknown): Onboarding {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const seen = Array.isArray(r.seen) ? [...new Set(r.seen.filter(isTour))] : [];
  return { samples: r.samples === true, seen };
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

export function markSamplesOffered(): void {
  if (!current.samples) write({ ...current, samples: true });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-renders the caller when a tour is seen or the tours are reset. */
export function useOnboarding(): Onboarding {
  return useSyncExternalStore(subscribe, getOnboarding, getOnboarding);
}

/** Test helper: forget what was seen. */
export function resetOnboardingForTests(): void {
  current = EMPTY;
}
