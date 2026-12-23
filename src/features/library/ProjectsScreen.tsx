// SPDX-License-Identifier: AGPL-3.0-only
import { t } from '../../i18n';
import { useState } from 'react';
import { areaOf, cragOf, distinctTags, filterProjects, matchesQuery, NO_FILTER, type ProjectFilter } from '../../model/overview';
import type { ID, Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { Button, IconButton } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { CloseIcon, PinIcon, PlusIcon, SearchIcon } from '../../ui/icons';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { ProjectCard } from './ProjectCard';

const STATUSES: { value: ProjectFilter['status']; label: string }[] = [
  { value: 'all', label: t.library.filterAll },
  { value: 'open', label: t.library.filterOpen },
  { value: 'sent', label: t.library.filterSent },
];

/** "My projects": every project, newest first, with status and place filters. */
export function ProjectsScreen({ list, broken, thumbs }: { list: Project[]; broken: number; thumbs: Map<ID, string> }) {
  const openSheet = useLibraryUi((s) => s.openSheet);
  const filter = useLibraryUi((s) => s.filter);
  const setFilter = useLibraryUi((s) => s.setFilter);
  const areas = distinctTags(list, areaOf);
  // Crags of the chosen area only: picking "Arco" leaves the crags of Arco to pick from.
  const crags = distinctTags(filter.area === null ? list : list.filter((p) => areaOf(p) === filter.area), cragOf);
  const [query, setQuery] = useState('');
  const shown = filterProjects(list, filter).filter((p) => matchesQuery(p, query));

  return (
    <>
      <ScreenHeader
        title={t.library.title}
        action={
          <IconButton
            label={t.library.add}
            data-tour="projects-add"
            className="mb-0.5 bg-accent text-on-accent! shadow-sm active:brightness-90"
            onClick={() => openSheet({ mode: 'add' })}
          >
            <PlusIcon />
          </IconButton>
        }
      />

      {list.length > 0 && (
        <div className="px-4 pt-1">
          <label
            className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-panel px-3 text-muted focus-within:border-accent"
            data-tour="projects-search"
          >
            <SearchIcon className="size-[18px] shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.library.search}
              aria-label={t.library.search}
              className="min-w-0 flex-1 bg-transparent text-fg placeholder:text-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button type="button" aria-label={t.actions.close} onClick={() => setQuery('')} className="-mr-2 flex size-11 items-center justify-center">
                <CloseIcon className="size-4" />
              </button>
            )}
          </label>
        </div>
      )}

      {list.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto px-4" role="group" aria-label={t.library.filters}>
          {STATUSES.map((s) => (
            <Chip key={s.value} on={filter.status === s.value} onClick={() => setFilter({ ...filter, status: s.value })}>
              {s.label}
            </Chip>
          ))}
          {areas.length > 0 && <Divider />}
          {areas.map((area) => (
            <Chip
              key={`a:${area}`}
              icon={<PinIcon />}
              on={filter.area === area}
              onClick={() => setFilter({ ...filter, area: filter.area === area ? null : area, crag: null })}
            >
              {area}
            </Chip>
          ))}
          {crags.length > 0 && <Divider />}
          {crags.map((crag) => (
            <Chip
              key={`c:${crag}`}
              on={filter.crag === crag}
              onClick={() => setFilter({ ...filter, crag: filter.crag === crag ? null : crag })}
            >
              {crag}
            </Chip>
          ))}
        </div>
      )}

      <div className="px-4 pt-2 pb-24">
        {broken > 0 && (
          <p role="alert" className="mb-3 rounded-xl border border-danger px-3 py-2 text-sm text-danger">
            {t.library.broken(broken)}
          </p>
        )}

        {list.length === 0 && (
          <div className="mx-auto mt-16 max-w-sm px-4 text-center">
            <p className="font-serif text-2xl font-semibold">{t.library.empty}</p>
            <p className="mt-1 text-[15px] text-muted">{t.library.emptyHint}</p>
          </div>
        )}

        {list.length > 0 && shown.length === 0 && (
          <div className="mt-10 flex flex-col items-center gap-2 text-center">
            <p className="text-[15px] text-muted">{t.library.noMatch}</p>
            <Button
              onClick={() => {
                setFilter(NO_FILTER);
                setQuery('');
              }}
            >
              {t.library.clearFilters}
            </Button>
          </div>
        )}

        <ul className="flex flex-col gap-2.5" aria-label={t.library.title}>
          {shown.map((p) => (
            <ProjectCard key={p.id} project={p} thumbUrl={thumbs.get(p.id)} />
          ))}
        </ul>
      </div>
    </>
  );
}

function Divider() {
  return <span className="mx-1 my-3 w-px shrink-0 bg-line" aria-hidden />;
}
