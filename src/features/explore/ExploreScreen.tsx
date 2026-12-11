import { navigate } from '../../app/router';
import { t } from '../../i18n/it';
import { groupByPlace, type ProjectFilter } from '../../model/overview';
import type { Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { ChevronRightIcon, CompassIcon, PinIcon } from '../../ui/icons';
import { ScreenHeader, SectionTitle } from '../../ui/ScreenHeader';

/**
 * Explore. Without a backend (M6) it shows the user's own projects by place
 * (area → crag tags); the community beta search is announced, not built.
 */
export function ExploreScreen({ list }: { list: Project[] }) {
  const setFilter = useLibraryUi((s) => s.setFilter);
  const areas = groupByPlace(list);
  const tagged = list.some((p) => p.meta.area || p.meta.crag);

  const open = (place: Pick<ProjectFilter, 'area' | 'crag'>) => {
    setFilter({ status: 'all', ...place });
    navigate.tab('projects');
  };

  return (
    <>
      <ScreenHeader title={t.explore.title} />
      <div className="flex flex-col gap-5 px-3 pt-1 pb-4">
        <section>
          <SectionTitle>{t.explore.places}</SectionTitle>
          {!tagged ? (
            <p className="text-[15px] text-muted">{t.explore.noPlaces}</p>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-[13px] text-muted">{t.explore.placesHint}</p>
              {areas.map((area) => (
                <div key={area.name || '-'}>
                  <button
                    type="button"
                    onClick={() => open({ area: area.name, crag: null })}
                    className="flex min-h-11 w-full items-center gap-2 text-left"
                  >
                    <PinIcon className="size-5 shrink-0 text-accent" />
                    <span className="min-w-0 flex-1 truncate text-lg font-bold">{area.name || t.explore.noArea}</span>
                    <span className="text-[13px] font-semibold text-muted">{t.explore.count(area.projects.length)}</span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted" />
                  </button>
                  <ul className="grid grid-cols-2 gap-2" aria-label={area.name || t.explore.noArea}>
                    {area.crags.map((crag) => (
                      <li key={crag.name || '-'}>
                        <button
                          type="button"
                          onClick={() => open({ area: area.name, crag: crag.name })}
                          className="flex h-full min-h-11 w-full flex-col gap-1 rounded-xl border border-line bg-panel p-3 text-left active:bg-panel-2"
                        >
                          <span className="truncate text-[15px] font-bold">{crag.name || t.explore.noCrag}</span>
                          <span className="text-[13px] font-semibold text-muted">{t.explore.count(crag.projects.length)}</span>
                          <span className="line-clamp-2 text-[13px] text-muted">
                            {crag.projects.map((p) => [p.meta.name, p.meta.grade].filter(Boolean).join(' ')).join(', ')}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-dashed border-line p-4">
          <div className="flex items-center gap-2">
            <CompassIcon className="size-5 text-accent" />
            <h2 className="flex-1 text-base font-bold">{t.explore.communityTitle}</h2>
            <span className="rounded-full bg-panel-2 px-2 py-0.5 text-xs font-semibold text-muted">{t.explore.soon}</span>
          </div>
          <p className="mt-2 text-[13px] text-muted">{t.explore.communityText}</p>
        </section>
      </div>
    </>
  );
}
