// SPDX-License-Identifier: AGPL-3.0-only
import { useCallback, useMemo } from 'react';
import { navigate } from '../../app/router';
import type { CatalogPlace } from '../../catalog/types';
import { api } from '../../community/api';
import { t } from '../../i18n';
import { PinIcon } from '../../ui/icons';
import { SectionTitle } from '../../ui/ScreenHeader';
import { CragMap } from '../explore/CragMap';
import { otherCrags } from '../explore/mapLayout';
import type { MapPoint } from '../map/geo';
import { useServer } from './hooks';
import { BetaRow, Waiting } from './parts';

const NOTHING: never[] = [];

/** Explore › Community: the crags with public betas on the map, and the latest ones. */
export function CommunityExplore({ onNew }: { onNew: (place: CatalogPlace) => void }) {
  const { data, error, reload } = useServer('explore', async () => {
    const [places, latest] = await Promise.all([api.places(), api.latest()]);
    return { places, latest };
  });
  const places = data?.places ?? NOTHING;
  const points = useMemo<MapPoint[]>(() => places.map((p) => ({ id: p.key, lat: p.lat, lon: p.lon, label: p.name, count: p.count })), [places]);
  const others = useCallback(
    (all: Iterable<CatalogPlace>) => {
      const shown = new Set(places.map((p) => p.key));
      return otherCrags(all, places, []).filter((p) => !shown.has(`${p.source}:${p.id}`));
    },
    [places],
  );
  const c = t.community;

  return (
    <>
      <section data-tour="explore-map">
        <CragMap
          // The map frames its marks when it opens: it waits for them, or opens without if they do not come.
          key={data ? 'ready' : 'waiting'}
          points={points}
          look="community"
          onOpen={navigate.crag}
          others={others}
          onNew={onNew}
          pinName={(label, n) => `${label}: ${c.count(n)}`}
          empty={data ? c.none : error ? c.errors[error] : c.loading}
          legend={c.publicBeta}
        />
      </section>

      <section>
        <SectionTitle>{c.latest}</SectionTitle>
        {!data ? (
          <Waiting error={error} onRetry={reload} />
        ) : data.latest.length === 0 ? (
          <p className="px-1 text-[14px] text-muted">{c.none}</p>
        ) : (
          <ul className="card divide-y divide-line overflow-hidden" aria-label={c.latest}>
            {data.latest.map((b) => (
              <BetaRow key={b.id} beta={b} by="route" />
            ))}
          </ul>
        )}
      </section>

      {places.length > 0 && (
        <section>
          <SectionTitle>{c.crags}</SectionTitle>
          <ul className="grid grid-cols-2 gap-2" aria-label={c.crags}>
            {[...places]
              .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
              .map((p) => (
                <li key={p.key}>
                  <button type="button" onClick={() => navigate.crag(p.key)} className="card flex h-full min-h-11 w-full flex-col gap-0.5 p-3 text-left active:bg-panel-2">
                    <span className="flex min-w-0 items-center gap-1">
                      <PinIcon className="size-4 shrink-0 text-rust" />
                      <span className="truncate text-[16px] leading-tight font-semibold">{p.name}</span>
                    </span>
                    {p.area && <span className="truncate text-[13px] text-muted">{p.area}</span>}
                    <span className="text-[13px] text-muted">{c.count(p.count)}</span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}
    </>
  );
}
