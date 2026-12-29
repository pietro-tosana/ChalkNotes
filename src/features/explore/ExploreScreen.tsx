// SPDX-License-Identifier: AGPL-3.0-only
import { navigate } from '../../app/router';
import { COMMUNITY_ON } from '../../community/api';
import { t } from '../../i18n';
import { groupByPlace, type ProjectFilter } from '../../model/overview';
import type { Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { ChevronRightIcon, PinIcon } from '../../ui/icons';
import { ScreenHeader, SectionTitle } from '../../ui/ScreenHeader';
import { Segmented } from '../../ui/Segmented';
import { CommunityExplore } from '../community/CommunityExplore';
import { ProjectMap } from './ProjectMap';

/**
 * Explore: the public betas of the community, or the climber's own projects on the map and by place
 * (area → crag tags). Without a community server only the second.
 */
export function ExploreScreen({ list }: { list: Project[] }) {
  const view = useLibraryUi((s) => s.exploreView);
  const setView = useLibraryUi((s) => s.setExploreView);
  const openSheet = useLibraryUi((s) => s.openSheet);
  return (
    <>
      <ScreenHeader title={t.explore.title} />
      <div className="flex flex-col gap-5 px-4 pt-1 pb-4">
        {COMMUNITY_ON && (
          <div data-tour="explore-views">
            <Segmented
              label={t.community.views}
              value={view}
              options={[
                { value: 'community', label: t.community.name },
                { value: 'mine', label: t.community.mine },
              ]}
              onChange={setView}
            />
          </div>
        )}
        {COMMUNITY_ON && view === 'community' ? <CommunityExplore onNew={(place) => openSheet({ mode: 'create', place })} /> : <MyPlaces list={list} />}
      </div>
    </>
  );
}

function MyPlaces({ list }: { list: Project[] }) {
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
    </>
  );
}
