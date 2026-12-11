import { navigate } from '../../app/router';
import { t } from '../../i18n/it';
import { groupByPlace } from '../../model/overview';
import type { Project } from '../../model/types';
import { useLibraryUi } from '../../store/libraryStore';
import { CompassIcon, PinIcon } from '../../ui/icons';
import { ScreenHeader, SectionTitle } from '../../ui/ScreenHeader';

/**
 * Explore. Without a backend (M6) it shows the user's own projects by place;
 * the community beta search is announced, not built.
 */
export function ExploreScreen({ list }: { list: Project[] }) {
  const setFilter = useLibraryUi((s) => s.setFilter);
  const places = groupByPlace(list);
  const named = places.filter((p) => p.name);

  const open = (place: string) => {
    setFilter({ status: 'all', place });
    navigate.tab('projects');
  };

  return (
    <>
      <ScreenHeader title={t.explore.title} />
      <div className="flex flex-col gap-5 px-3 pt-1 pb-4">
        <section>
          <SectionTitle>{t.explore.places}</SectionTitle>
          {named.length === 0 ? (
            <p className="text-[15px] text-muted">{t.explore.noPlaces}</p>
          ) : (
            <>
              <p className="mb-2 text-[13px] text-muted">{t.explore.placesHint}</p>
              <ul className="grid grid-cols-2 gap-2" aria-label={t.explore.places}>
                {places.map((place) => (
                  <li key={place.name || '-'}>
                    <button
                      type="button"
                      onClick={() => open(place.name)}
                      className="flex h-full min-h-11 w-full flex-col gap-1 rounded-xl border border-line bg-panel p-3 text-left active:bg-panel-2"
                    >
                      <span className="flex items-center gap-1.5 text-accent">
                        <PinIcon className="size-4 shrink-0" />
                        <span className="truncate text-[15px] font-bold text-chalk">{place.name || t.explore.noPlace}</span>
                      </span>
                      <span className="text-[13px] font-semibold text-muted">{t.explore.count(place.projects.length)}</span>
                      <span className="line-clamp-2 text-[13px] text-muted">
                        {place.projects.map((p) => [p.meta.name, p.meta.grade].filter(Boolean).join(' ')).join(', ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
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
