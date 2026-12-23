// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it as test } from 'vitest';
import { en, type Strings } from './en';
import { es } from './es';
import { fr } from './fr';
import { getLocale, LOCALE_NAMES, LOCALES, setLocale, t } from './index';
import { it } from './it';

type Tree = { [key: string]: unknown };

/** Every leaf path, with functions marked so their arity can be compared too. */
function leaves(node: unknown, path = ''): string[] {
  if (typeof node === 'function') return [`${path}()${node.length}`];
  if (typeof node === 'string') return [path];
  return Object.entries(node as Tree).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
}

function strings(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (typeof node === 'function') {
    const fn = node as (...args: unknown[]) => unknown;
    return [0, 1, 2, 7].map((n) => String(fn(n, n + 3)));
  }
  return Object.values(node as Tree).flatMap(strings);
}

const all: Record<string, Strings> = { en, fr, es, it };

describe('locales', () => {
  test('have exactly the same keys as English', () => {
    const ref = leaves(en).sort();
    for (const [name, strs] of Object.entries(all)) expect(leaves(strs).sort(), name).toEqual(ref);
  });

  test('have no empty strings', () => {
    for (const [name, strs] of Object.entries(all)) {
      for (const s of strings(strs)) expect(s.trim(), name).not.toBe('');
    }
  });

  test('are all listed with a native name', () => {
    expect([...LOCALES].sort()).toEqual(Object.keys(all).sort());
    for (const l of LOCALES) expect(LOCALE_NAMES[l]).toBeTruthy();
  });

  test('English is the default and setLocale swaps the live strings', () => {
    expect(getLocale()).toBe('en');
    expect(t.tabs.projects).toBe('My projects');
    setLocale('it');
    expect(t.tabs.projects).toBe('I miei progetti');
    setLocale('fr');
    expect(t.log.reasons.pump).toBe('Bouteilles');
    setLocale('en');
    expect(t).toBe(en);
  });
});
