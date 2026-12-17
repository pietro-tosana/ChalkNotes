// SPDX-License-Identifier: MPL-2.0
import { useEffect, useMemo, useRef, useState } from 'react';
import { currentPosition } from '../../catalog/catalog';
import type { LatLon } from '../../catalog/types';
import { t } from '../../i18n';
import type { Project } from '../../model/types';
import { usePrefs } from '../../store/prefs';
import { CollapseIcon, FitIcon, FullscreenIcon, LocateIcon } from '../../ui/icons';
import type { MapPoint } from '../map/geo';
import { LazyMap } from '../map/LazyMap';
import { MapButton } from '../map/MapButton';
import type { MapController } from '../map/MapView';
import { mapPins, type MapPin } from './mapLayout';
import { SketchMap } from './SketchMap';

/** Where the map opens when no project has a position yet: the Alps, between the big crag areas. */
const EMPTY_VIEW = { center: { lat: 45.8, lon: 8.5 }, zoom: 4 };

/**
 * Explore's map: the climber's crags on a real, zoomable map (OpenFreeMap + relief), one rust pin
 * per crag with its number of projects, grouped when close. A pin opens that crag's projects.
 * The map can go full screen; "My position" only moves the view and nothing is stored or sent.
 * Without WebGL, or offline before the map was ever loaded, the sketch map is shown instead.
 */
export function ProjectMap({ list, onOpen }: { list: Project[]; onOpen: (pin: MapPin) => void }) {
  const { pins, unplaced } = useMemo(() => mapPins(list), [list]);
  const points = useMemo<MapPoint[]>(() => pins.map((p) => ({ id: p.key, lat: p.lat, lon: p.lon, label: p.label, count: p.projects.length })), [pins]);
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
    const pin = pins.find((p) => p.key === id);
    if (!pin) return;
    setFull(false);
    onOpen(pin);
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

  return (
    <div className="flex flex-col gap-2">
      <div
        className={full ? 'fixed inset-0 z-40 flex flex-col bg-page pt-[env(safe-area-inset-top)]' : 'card relative overflow-hidden p-0'}
        data-testid="project-map"
        data-pins={points.length}
      >
        <LazyMap
          className={full ? 'min-h-0 flex-1' : 'h-[min(56vh,420px)]'}
          theme={theme}
          ariaLabel={t.explore.mapTitle}
          mine={points}
          me={me}
          initial={points.length ? { fit: points } : EMPTY_VIEW}
          onMine={open}
          onReady={(c) => (ctrl.current = c)}
          onFail={() => setSketch(true)}
          fallback={<SketchMap pins={pins} onOpen={onOpen} />}
        />
        {!sketch && (
          <>
            {!points.length && (
              <p className="pointer-events-none absolute inset-x-3 top-3 rounded-xl bg-panel/95 px-3 py-2 text-center text-[13px] font-semibold text-fg shadow-sm">
                {t.explore.mapEmpty}
              </p>
            )}
            <div
              className={`absolute right-2 z-10 flex flex-col gap-2 ${full ? 'bottom-[calc(env(safe-area-inset-bottom)+12px)]' : 'bottom-2'}`}
            >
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
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-rust" aria-hidden />
          {t.explore.mapMine}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border-2 border-rust" aria-hidden />
          {t.explore.mapFriends}
        </span>
      </div>
      {sketch && <p className="text-[13px] text-muted">{t.map.sketch}</p>}
      {unplaced > 0 && <p className="text-[13px] text-muted">{t.explore.mapUnplaced(unplaced)}</p>}
    </div>
  );
}
