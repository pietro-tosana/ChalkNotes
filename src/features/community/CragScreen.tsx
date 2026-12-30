// SPDX-License-Identifier: AGPL-3.0-only
import { useMemo, useState } from 'react';
import { navigate } from '../../app/router';
import { cragOf } from '../../catalog/place';
import { api } from '../../community/api';
import type { PublicBeta } from '../../community/protocol';
import { t } from '../../i18n';
import type { ClimbStyle } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { PlusIcon } from '../../ui/icons';
import { decodeBeta } from '../io/betaLink';
import { GradeChip } from '../library/ProjectCard';
import { byRoute } from './routes';
import { useServer } from './hooks';
import { BetaRow, PageHeader, Waiting } from './parts';

/** The public betas of one crag, route by route (`#/crag/<key>`). */
export function CragScreen({ place }: { place: string }) {
  const { data, error, reload } = useServer(place, () => api.atPlace(place));
  const [style, setStyle] = useState<ClimbStyle | null>(null);
  const openSheet = useLibraryUi((s) => s.openSheet);
  const c = t.community;
  const first = data?.[0];
  const both = !!data && new Set(data.map((b) => b.style)).size > 1;
  const routes = useMemo(() => byRoute((data ?? []).filter((b) => !style || !both || b.style === style)), [data, style, both]);

  /** The create sheet lives on the tabs: it opens over Explore with Where filled. */
  const startHere = async (beta: PublicBeta) => {
    const crag = await decodeBeta(beta.payload).then(
      ({ project }) => cragOf(project.meta.location),
      () => null,
    );
    openSheet({ mode: 'create', ...(crag ? { place: crag } : { pin: { ...beta.place } }) });
    navigate.tab('explore');
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={<span className="truncate">{first?.place.name ?? c.name}</span>}
        sub={data ? [first?.area, c.count(data.length)].filter(Boolean).join(' · ') : undefined}
      />
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-4">
        {!data ? (
          <Waiting error={error} onRetry={reload} />
        ) : data.length === 0 ? (
          <p className="py-6 text-center text-[15px] text-muted">{c.cragEmpty}</p>
        ) : (
          <div className="flex flex-col gap-5">
            {both && (
              <div className="-mb-3 flex gap-2" role="group" aria-label={c.filters}>
                <Chip on={!style} onClick={() => setStyle(null)}>
                  {c.all}
                </Chip>
                {(['boulder', 'lead'] as const).map((s) => (
                  <Chip key={s} on={style === s} onClick={() => setStyle(s)}>
                    {c.styles[s]}
                  </Chip>
                ))}
              </div>
            )}
            {routes.map((r) => (
              <section key={r.key}>
                <h2 className="mb-2 flex min-w-0 items-center gap-1.5 px-1">
                  <span className="truncate font-serif text-[20px] leading-tight font-semibold">{r.name}</span>
                  <GradeChip grade={r.grade} />
                  <span className="ml-auto shrink-0 pl-2 text-[13px] text-muted">{c.onRoute(r.betas.length)}</span>
                </h2>
                <ul className="card divide-y divide-line overflow-hidden" aria-label={r.name}>
                  {r.betas.map((b) => (
                    <BetaRow key={b.id} beta={b} by="author" />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>
      {first && (
        <div className="pb-safe-tab border-t border-line bg-panel px-4 pt-3">
          <Button variant="primary" block onClick={() => void startHere(first)}>
            <PlusIcon />
            {t.explore.newHere}
          </Button>
        </div>
      )}
    </div>
  );
}
