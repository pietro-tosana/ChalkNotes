// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { currentPosition } from '../../catalog/catalog';
import type { CatalogPlace, LatLon } from '../../catalog/types';
import { t } from '../../i18n';
import { usePrefs } from '../../store/prefs';
import { Button, IconButton } from '../../ui/Button';
import { CloseIcon, CollapseIcon, FitIcon, FullscreenIcon, LocateIcon, PlusIcon } from '../../ui/icons';
import type { MapPoint, MapViewState } from '../map/geo';
import { LazyMap } from '../map/LazyMap';
import { MapButton, ZoomButtons } from '../map/MapButton';
import type { MapController } from '../map/MapView';
import { placeKey, useCatalogCrags } from '../map/useCatalogCrags';
import { SketchMap } from './SketchMap';

/** Where the map opens when there is nothing to show yet: the Alps, between the big crag areas. */
const EMPTY_VIEW = { center: { lat: 45.8, lon: 8.5 }, zoom: 4 };

interface Props {
  /** The crags to show, with their number (projects, or public betas). */
  points: MapPoint[];
  /** Rust pins for the climber's own crags, rust rings for the public betas. */
  look: 'mine' | 'community';
  onOpen: (id: string) => void;
  /** The crags of the catalog left to show as green dots, next to `points`. */
  others: (places: Iterable<CatalogPlace>) => CatalogPlace[];
  /** "New project here" on a crag of the catalog. */
  onNew: (place: CatalogPlace) => void;
  /** Names a pin with its number, for screen readers. */
  pinName: (label: string, n: number) => string;
  empty: string;
  legend: ReactNode;
}

/**
 * The map of Explore, for the climber's own crags (`ProjectMap`) and for the public betas
 * (`CommunityExplore`): a real, zoomable map (OpenFreeMap + relief), one mark per crag with its
 * number, grouped when close; a tap opens it. Zoomed in, the other crags of our static catalog are
 * green dots: a tap names one and offers to start a project there.
 * The map can go full screen; "My position" only moves the view and nothing is stored or sent.
 * Without WebGL, or offline before the map was ever loaded, the sketch map is shown instead.
 */
export function CragMap({ points, look, onOpen, others, onNew, pinName, empty, legend }: Props) {
  const [view, setView] = useState<MapViewState | null>(null);
  const { places, zoomedIn } = useCatalogCrags(view);
  const [spot, setSpot] = useState<CatalogPlace | null>(null);

  const crags = useMemo<MapPoint[]>(
    () => others(places.values()).map((p) => ({ id: placeKey(p), lat: p.lat!, lon: p.lon!, label: p.name })),
    [places, others],
  );
  const { theme } = usePrefs();
  const [full, setFull] = useState(false);
  const [sketch, setSketch] = useState(false);
  const [me, setMe] = useState<LatLon | null>(null);
  const ctrl = useRef<MapController | null>(null);

  // Escape closes the full screen map (keyboard users, desktop).
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  const open = (id: string) => {
    setFull(false);
    onOpen(id);
  };

  const locate = async () => {
    try {
      const here = await currentPosition();
      setMe(here);
      ctrl.current?.flyTo(here, 11);
    } catch (err) {
      console.warn('No position', err);
    }
  };

  const fitAll = () => ctrl.current?.fit(points);

  const startHere = (place: CatalogPlace) => {
    setSpot(null);
    setFull(false);
    onNew(place);
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        className={full ? 'fixed inset-0 z-40 flex flex-col bg-page pt-[env(safe-area-inset-top)]' : 'card relative overflow-hidden p-0'}
        data-testid={look === 'mine' ? 'project-map' : 'community-map'}
        data-pins={points.length}
        data-crags={crags.length}
      >
        <LazyMap
          className={full ? 'min-h-0 flex-1' : 'h-[min(56vh,420px)]'}
          theme={theme}
          ariaLabel={t.explore.mapTitle}
          {...(look === 'mine' ? { mine: points, onMine: open } : { community: points, onCommunity: open })}
          crags={zoomedIn ? crags : []}
          me={me}
          initial={points.length ? { fit: points } : EMPTY_VIEW}
          onCrag={(id) => setSpot(places.get(id) ?? null)}
          onView={(v) => {
            setView(v);
            setSpot(null);
          }}
          onReady={(c) => (ctrl.current = c)}
          onFail={() => setSketch(true)}
          fallback={<SketchMap pins={points} onOpen={onOpen} name={pinName} empty={empty} />}
        />
        {!sketch && (
          <>
            {!points.length && (
              <p className="pointer-events-none absolute inset-x-3 top-3 rounded-xl bg-panel/95 px-3 py-2 text-center text-[13px] font-semibold text-fg shadow-sm">
                {empty}
              </p>
            )}
            <div
              className={`absolute right-2 z-10 flex flex-col gap-2 ${full ? 'bottom-[calc(env(safe-area-inset-bottom)+12px)]' : 'bottom-2'}`}
            >
              <ZoomButtons map={ctrl} />
              <MapButton label={t.map.myPosition} onClick={() => void locate()}>
                <LocateIcon />
              </MapButton>
              {points.length > 0 && (
                <MapButton label={t.map.showAll} onClick={fitAll}>
                  <FitIcon />
                </MapButton>
              )}
              <MapButton label={full ? t.map.close : t.map.expand} onClick={() => setFull((f) => !f)}>
                {full ? <CollapseIcon /> : <FullscreenIcon />}
              </MapButton>
            </div>
            {spot && (
              <div
                className={`absolute inset-x-2 z-20 flex flex-col gap-2 rounded-2xl border border-line bg-panel p-3 shadow-lg ${full ? 'bottom-[calc(env(safe-area-inset-bottom)+8px)]' : 'bottom-2'}`}
                role="group"
                aria-label={spot.name}
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif text-[19px] leading-tight font-semibold">{spot.name}</p>
                    <p className="truncate text-[13px] text-muted">
                      {[spot.boulder ? t.place.boulder : t.place.kind[spot.kind], ...spot.parents.slice(0, 2).map((r) => r.name)].join(' · ')}
                    </p>
                  </div>
                  <IconButton label={t.explore.closeCrag} onClick={() => setSpot(null)}>
                    <CloseIcon />
                  </IconButton>
                </div>
                <Button variant="primary" block onClick={() => startHere(spot)}>
                  <PlusIcon />
                  {t.explore.newHere}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className={`size-2.5 rounded-full ${look === 'mine' ? 'bg-rust' : 'border-2 border-rust'}`} aria-hidden />
          {legend}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-accent" aria-hidden />
          {t.explore.mapCrags}
        </span>
      </div>
      {sketch && <p className="text-[13px] text-muted">{t.map.sketch}</p>}
    </div>
  );
}
