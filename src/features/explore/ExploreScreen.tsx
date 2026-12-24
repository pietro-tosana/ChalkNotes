// SPDX-License-Identifier: AGPL-3.0-only
import { navigate } from '../../app/router';
import { t } from '../../i18n';
import { groupByPlace, type ProjectFilter } from '../../model/overview';
import type { Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { ChevronRightIcon, CompassIcon, PinIcon } from '../../ui/icons';
import { ScreenHeader, SectionTitle } from '../../ui/ScreenHeader';
import { ProjectMap } from './ProjectMap';

/**
 * Explore. Without a backend (M6) it shows the user's own projects on a stylised map (projects
 * linked to a crag) and by place (area → crag tags); the community beta search is announced.
 */
export function ExploreScreen({ list }: { list: Project[] }) {
  const setFilter = useLibraryUi((s) => s.setFilter);
  const openSheet = useLibraryUi((s) => s.openSheet);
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
        <section data-tour="explore-map">
          <SectionTitle>{t.explore.mapTitle}</SectionTitle>
          <ProjectMap
            list={list}
            onOpen={(pin) => open({ area: null, crag: pin.crag })}
            onNew={(place) => openSheet({ mode: 'create', place })}
          />
        </section>

        <section data-tour="explore-places">
          <SectionTitle>{t.explore.places}</SectionTitle>
          {!tagged ? (
            <p className="text-[14px] text-muted">{t.explore.noPlaces}</p>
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
                    <PinIcon className="size-5 shrink-0 text-rust" />
                    <span className="min-w-0 flex-1 truncate font-serif text-[22px] leading-tight font-semibold">{area.name || t.explore.noArea}</span>
                    <span className="text-[13px] text-muted">{t.explore.count(area.projects.length)}</span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted" />
                  </button>
                  <ul className="grid grid-cols-2 gap-2" aria-label={area.name || t.explore.noArea}>
                    {area.crags.map((crag) => (
                      <li key={crag.name || '-'}>
                        <button
                          type="button"
                          onClick={() => open({ area: area.name, crag: crag.name })}
                          className="flex h-full min-h-11 w-full flex-col gap-0.5 card p-3 text-left active:bg-panel-2"
                        >
                          <span className="truncate text-[16px] leading-tight font-semibold">{crag.name || t.explore.noCrag}</span>
                          <span className="text-[13px] text-muted">{t.explore.count(crag.projects.length)}</span>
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

        <section className="card p-4" data-tour="explore-community">
          <div className="flex items-center gap-2">
            <CompassIcon className="size-5 text-accent" />
            <h2 className="flex-1 font-serif text-[19px] font-semibold">{t.explore.communityTitle}</h2>
            <span className="rounded-full bg-rust-soft px-2.5 py-1 text-[12px] font-semibold text-rust">{t.explore.soon}</span>
          </div>
          <p className="mt-2 text-[13px] text-muted">{t.explore.communityText}</p>
        </section>
      </div>
    </>
  );
}
