// SPDX-License-Identifier: AGPL-3.0-only
import { useSyncExternalStore } from 'react';
import { en, type Strings } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';

export type { Strings } from './en';

export const LOCALES = ['en', 'fr', 'es', 'it'] as const;
export type Locale = (typeof LOCALES)[number];

const STRINGS: Record<Locale, Strings> = { en, fr, es, it };

/** Each language named in itself, for the picker in Profile. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
};

/** BCP 47 tags for dates and numbers (en-GB: day before month, like the rest of Europe). */
const DATE_LOCALES: Record<Locale, string> = { en: 'en-GB', fr: 'fr-FR', es: 'es-ES', it: 'it-IT' };

/**
 * Stored in localStorage (not Dexie) so the first render is already in the right language.
 * It is a device preference, never part of a project or of the export.
 */
const STORAGE_KEY = 'chalknotes:locale';

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

function readStored(): Locale {
  try {
    const v = globalThis.localStorage?.getItem(STORAGE_KEY);
    return isLocale(v) ? v : 'en';
  } catch {
    return 'en';
  }
}

let current: Locale = readStored();

/**
 * The UI strings of the current language. A live binding: code that reads `t.x` at call
 * or render time always gets the current language (never copy a string at module level).
 */
export let t: Strings = STRINGS[current];

const listeners = new Set<() => void>();

export function getLocale(): Locale {
  return current;
}

/** Locale tag for Intl / toLocale*String. */
export function dateLocale(): string {
  return DATE_LOCALES[current];
}

export function setLocale(locale: Locale): void {
  if (locale === current) return;
  current = locale;
  t = STRINGS[locale];
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, locale);
  } catch {
    // Private mode or storage full: the choice lasts for this visit only.
  }
  syncDocumentLang();
  listeners.forEach((l) => l());
}

/**
 * On a device where no language was chosen, takes the browser's if the app speaks it (for this
 * visit: the choice in Profile stays the climber's). Used when a shared beta is opened.
 */
export function followBrowserLocale(languages: readonly string[] = navigator.languages): void {
  try {
    if (isLocale(globalThis.localStorage?.getItem(STORAGE_KEY))) return;
  } catch {
    // Private mode: nothing was chosen.
  }
  const found = languages.map((l) => l.slice(0, 2).toLowerCase()).find(isLocale);
  if (!found || found === current) return;
  current = found;
  t = STRINGS[found];
  syncDocumentLang();
  listeners.forEach((l) => l());
}

/** Keeps the language on screen for the next visits, if none was chosen (a shared beta was saved). */
export function rememberLocale(): void {
  try {
    if (!isLocale(globalThis.localStorage?.getItem(STORAGE_KEY))) globalThis.localStorage?.setItem(STORAGE_KEY, current);
  } catch {
    // Private mode or storage full: for this visit only.
  }
}

export function syncDocumentLang(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-renders the caller when the language changes. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, getLocale);
}
