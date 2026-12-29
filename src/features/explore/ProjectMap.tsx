// SPDX-License-Identifier: AGPL-3.0-only
import { useCallback, useMemo } from 'react';
import type { CatalogPlace } from '../../catalog/types';
import { t } from '../../i18n';
import type { Project } from '../../model/types';
import type { MapPoint } from '../map/geo';
import { CragMap } from './CragMap';
import { mapPins, otherCrags, type MapPin } from './mapLayout';

/** The climber's crags on the map, one rust pin each with its number of projects: a pin opens them. */
export function ProjectMap({ list, onOpen, onNew }: { list: Project[]; onOpen: (pin: MapPin) => void; onNew: (place: CatalogPlace) => void }) {
  const { pins, unplaced } = useMemo(() => mapPins(list), [list]);
  const points = useMemo<MapPoint[]>(() => pins.map((p) => ({ id: p.key, lat: p.lat, lon: p.lon, label: p.label, count: p.projects.length })), [pins]);
  /** The catalog's crags where the climber has no project yet. */
  const others = useCallback((places: Iterable<CatalogPlace>) => otherCrags(places, pins, list), [pins, list]);
  return (
    <div className="flex flex-col gap-2">
      <CragMap
        points={points}
        look="mine"
        onOpen={(id) => {
          const pin = pins.find((p) => p.key === id);
          if (pin) onOpen(pin);
        }}
        others={others}
        onNew={onNew}
        pinName={t.explore.mapPin}
        empty={t.explore.mapEmpty}
        legend={t.explore.mapMine}
      />
      {unplaced > 0 && <p className="text-[13px] text-muted">{t.explore.mapUnplaced(unplaced)}</p>}
    </div>
  );
}
