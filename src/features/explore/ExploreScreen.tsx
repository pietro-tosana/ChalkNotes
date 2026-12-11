import { navigate } from '../../app/router';
import { t } from '../../i18n';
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
      <div className="flex flex-col gap-5 px-4 pt-1 pb-4">
        <section>
          <SectionTitle>{t.explore.places}</SectionTitle>
          {!tagged ? (
            <p className="font-type text-[14px] text-muted">{t.explore.noPlaces}</p>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="font-type text-[13px] text-muted">{t.explore.placesHint}</p>
              {areas.map((area) => (
                <div key={area.name || '-'}>
                  <button
                    type="button"
                    onClick={() => open({ area: area.name, crag: null })}
                    className="flex min-h-11 w-full items-center gap-2 text-left"
                  >
                    <PinIcon className="size-5 shrink-0 text-crayon" />
                    <span className="min-w-0 flex-1 truncate font-hand text-[24px] leading-tight font-bold">{area.name || t.explore.noArea}</span>
                    <span className="font-type text-[13px] text-muted">{t.explore.count(area.projects.length)}</span>
                    <ChevronRightIcon className="size-4 shrink-0 text-fg" />
                  </button>
                  <ul className="grid grid-cols-2 gap-2" aria-label={area.name || t.explore.noArea}>
                    {area.crags.map((crag) => (
                      <li key={crag.name || '-'}>
                        <button
                          type="button"
                          onClick={() => open({ area: area.name, crag: crag.name })}
                          className="flex h-full min-h-11 w-full flex-col gap-0.5 border-[1.5px] border-fg bg-paper p-3 text-left shadow-[2px_2px_0_rgb(31_42_60/0.15)] active:bg-panel-2"
                        >
                          <span className="truncate font-hand text-[19px] leading-tight font-bold">{crag.name || t.explore.noCrag}</span>
                          <span className="font-type text-[13px] text-muted">{t.explore.count(crag.projects.length)}</span>
                          <span className="line-clamp-2 font-type text-[13px] text-muted">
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

        <section className="border-[1.5px] border-dashed border-fg/60 p-4">
          <div className="flex items-center gap-2">
            <CompassIcon className="size-5 text-fg" />
            <h2 className="flex-1 font-hand text-[19px] font-bold">{t.explore.communityTitle}</h2>
            <span className="stamp text-[11px] text-crayon">{t.explore.soon}</span>
          </div>
          <p className="mt-2 font-type text-[13px] text-muted">{t.explore.communityText}</p>
        </section>
      </div>
    </>
  );
}
