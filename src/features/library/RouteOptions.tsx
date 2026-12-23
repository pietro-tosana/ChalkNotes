// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react';
import { matchRoutes, routesOf } from '../../catalog/catalog';
import type { CatalogPlace } from '../../catalog/types';
import { t } from '../../i18n';

/** A big area holds thousands of routes: the first ones, then typing finds the others. */
const MAX_SHOWN = 60;

/** The routes the catalog has for the linked crag; empty when it has none or cannot be read. */
export function useCragRoutes(crag: CatalogPlace | null): CatalogPlace[] {
  const [routes, setRoutes] = useState<CatalogPlace[]>([]);
  const key = crag ? `${crag.source}:${crag.id}` : '';
  useEffect(() => {
    setRoutes([]);
    if (!crag) return;
    const ctrl = new AbortController();
    routesOf(crag, ctrl.signal)
      .then((found) => !ctrl.signal.aborted && setRoutes(found))
      .catch((err) => !ctrl.signal.aborted && console.warn('Routes of the crag not loaded', err));
    return () => ctrl.abort();
    // The key says which crag it is; the object is new at every pick.
  }, [key]);
  return routes;
}

/** Under the name field: the routes of the linked crag, all of them before a letter is typed. */
export function RouteOptions({
  crag,
  routes,
  text,
  typed,
  onPick,
}: {
  crag: CatalogPlace;
  routes: CatalogPlace[];
  text: string;
  /** The name was typed now (not the one of a project being edited): say when it is not listed. */
  typed: boolean;
  onPick: (route: CatalogPlace) => void;
}) {
  const found = matchRoutes(routes, text);
  if (!found.length) return typed ? <p className="mt-1.5 text-sm text-muted">{t.form.routeNotListed}</p> : null;
  const label = t.form.routesOf(crag.name);
  return (
    <div className="card mt-1.5 overflow-hidden">
      <p className="border-b border-line px-3 py-1.5 text-xs font-semibold text-muted">
        {label} · {found.length}
      </p>
      <ul className="max-h-60 divide-y divide-line overflow-y-auto overscroll-contain px-3" aria-label={label}>
        {found.slice(0, MAX_SHOWN).map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onPick(r)} className="flex min-h-11 w-full items-center gap-2 py-1.5 text-left active:bg-panel-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{r.name}</span>
                {r.parents[0] && r.parents[0].id !== crag.id && <span className="block truncate text-xs text-muted">{r.parents[0].name}</span>}
              </span>
              {r.grade && <span className="shrink-0 text-sm font-semibold text-rust">{r.grade}</span>}
            </button>
          </li>
        ))}
        {found.length > MAX_SHOWN && <li className="py-2 text-xs text-muted">{t.form.moreRoutes(MAX_SHOWN, found.length)}</li>}
      </ul>
    </div>
  );
}
