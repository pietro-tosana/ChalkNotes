// SPDX-License-Identifier: AGPL-3.0-only
import { fold } from '../../catalog/geo';
import type { PublicBeta } from '../../community/protocol';

export interface RouteGroup {
  key: string;
  name: string;
  grade?: string;
  betas: PublicBeta[];
}

/**
 * The betas of a crag by route: the same name, whatever the capitals and accents, and the same
 * style. The name and grade shown are the ones most climbers wrote; the most thanked beta is first.
 */
export function byRoute(betas: PublicBeta[]): RouteGroup[] {
  const groups = new Map<string, PublicBeta[]>();
  for (const b of betas) {
    const key = `${b.style} ${fold(b.name).trim()}`;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  return [...groups]
    .map(([key, list]) => {
      const grade = mostUsed(list.flatMap((b) => b.grade ?? []));
      return { key, name: mostUsed(list.map((b) => b.name))!, ...(grade ? { grade } : {}), betas: [...list].sort((a, b) => b.thanks - a.thanks || a.createdAt - b.createdAt) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function mostUsed(values: string[]): string | undefined {
  const n = new Map<string, number>();
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}
