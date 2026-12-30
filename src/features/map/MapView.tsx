// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef } from 'react';
import type { FeatureCollection, Point } from 'geojson';
import { AttributionControl, Map as MlMap, setWorkerUrl, type GeoJSONSource, type MapGeoJSONFeature } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { LatLon } from '../../catalog/types';
import { getLocale } from '../../i18n';
import type { Theme } from '../../store/prefs';
import { boundsOf, nearestHit, type MapPoint, type MapViewState } from './geo';
import { FONT, mapPalette, mapStyle, type MapPalette } from './mapStyle';

setWorkerUrl(workerUrl);

export interface MapController {
  /** Frames these points (or does nothing without any). */
  fit: (points: LatLon[], animate?: boolean) => void;
  flyTo: (p: LatLon, zoom?: number) => void;
  /** One step in (+1) or out (-1), around the centre. */
  zoomBy: (delta: number) => void;
  view: () => MapViewState;
}

export interface MapViewProps {
  theme: Theme;
  ariaLabel: string;
  /** The climber's crags: rust pins with their number of projects, grouped when close. */
  mine?: MapPoint[];
  /** Crags with public betas: rust rings with their number, grouped when close. */
  community?: MapPoint[];
  /** Crags of the catalog: green dots, named when zoomed in. */
  crags?: MapPoint[];
  /** The phone's position, shown only on this device after "My position". */
  me?: LatLon | null;
  /** First view: these points framed, else a centre and zoom. */
  initial: { fit?: LatLon[]; center?: LatLon; zoom?: number };
  onMine?: (id: string) => void;
  onCommunity?: (id: string) => void;
  onCrag?: (id: string) => void;
  /** After every move (pan, pinch, fly). */
  onView?: (view: MapViewState) => void;
  onReady?: (ctrl: MapController) => void;
  /** The map could not start (style or tiles unreachable): the caller shows the sketch map. */
  onFail?: (why: string) => void;
  className?: string;
}

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };
const START_TIMEOUT_MS = 12_000;

function collection(points: MapPoint[] | undefined): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: (points ?? []).map((p) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
      properties: { id: p.id, label: p.label, count: p.count ?? 1 },
    })),
  };
}

const meCollection = (me: LatLon | null | undefined): FeatureCollection =>
  me ? { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [me.lon, me.lat] }, properties: {} }] } : EMPTY;

/** Pins on top of the base map: catalog crags under the climber's own, the phone's dot on top. */
function addOverlays(map: MlMap, p: MapPalette, data: { mine: FeatureCollection; community: FeatureCollection; crags: FeatureCollection; me: FeatureCollection }) {
  map.addSource('crags', { type: 'geojson', data: data.crags, cluster: true, clusterRadius: 36, clusterMaxZoom: 11 });
  map.addSource('mine', {
    type: 'geojson',
    data: data.mine,
    cluster: true,
    clusterRadius: 44,
    clusterMaxZoom: 12,
    clusterProperties: { projects: ['+', ['get', 'count']] },
  });
  map.addSource('community', {
    type: 'geojson',
    data: data.community,
    cluster: true,
    clusterRadius: 44,
    clusterMaxZoom: 12,
    clusterProperties: { betas: ['+', ['get', 'count']] },
  });
  map.addSource('me', { type: 'geojson', data: data.me });
  const label = (id: string, source: string, color: string, minzoom: number, size: number) =>
    map.addLayer({
      id,
      type: 'symbol',
      source,
      minzoom,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'text-field': ['get', 'label'],
        'text-font': FONT.bold,
        'text-size': size,
        'text-anchor': 'left',
        'text-offset': [1.3, 0],
        'text-max-width': 10,
        'text-optional': true,
      },
      paint: { 'text-color': color, 'text-halo-color': p.halo, 'text-halo-width': 2 },
    });

  map.addLayer({
    id: 'crag-cluster',
    type: 'circle',
    source: 'crags',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': p.crag,
      'circle-opacity': 0.9,
      'circle-radius': ['step', ['get', 'point_count'], 11, 10, 14, 50, 17],
      'circle-stroke-color': p.pinStroke,
      'circle-stroke-width': 2,
    },
  });
  map.addLayer({
    id: 'crag-cluster-count',
    type: 'symbol',
    source: 'crags',
    filter: ['has', 'point_count'],
    layout: { 'text-field': ['to-string', ['get', 'point_count']], 'text-font': FONT.bold, 'text-size': 11, 'text-allow-overlap': true },
    paint: { 'text-color': p.onPin },
  });
  map.addLayer({
    id: 'crag-pin',
    type: 'circle',
    source: 'crags',
    filter: ['!', ['has', 'point_count']],
    paint: { 'circle-color': p.crag, 'circle-radius': 7, 'circle-stroke-color': p.pinStroke, 'circle-stroke-width': 2 },
  });
  label('crag-label', 'crags', p.crag, 10, 12);

  // Other climbers' betas: a ring, where the climber's own crags are full.
  map.addLayer({
    id: 'community-cluster',
    type: 'circle',
    source: 'community',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': p.halo,
      'circle-radius': ['step', ['get', 'betas'], 16, 10, 19, 50, 23],
      'circle-stroke-color': p.mine,
      'circle-stroke-width': 3,
    },
  });
  map.addLayer({
    id: 'community-pin',
    type: 'circle',
    source: 'community',
    filter: ['!', ['has', 'point_count']],
    paint: { 'circle-color': p.halo, 'circle-radius': 14, 'circle-stroke-color': p.mine, 'circle-stroke-width': 3 },
  });
  map.addLayer({
    id: 'community-count',
    type: 'symbol',
    source: 'community',
    layout: {
      'text-field': ['to-string', ['coalesce', ['get', 'betas'], ['get', 'count']]],
      'text-font': FONT.bold,
      'text-size': 13,
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: { 'text-color': p.mine },
  });
  label('community-label', 'community', p.label, 0, 13);

  map.addLayer({
    id: 'mine-cluster',
    type: 'circle',
    source: 'mine',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': p.mine,
      'circle-radius': ['step', ['get', 'projects'], 15, 5, 18, 20, 22],
      'circle-stroke-color': p.pinStroke,
      'circle-stroke-width': 2.5,
    },
  });
  map.addLayer({
    id: 'mine-pin',
    type: 'circle',
    source: 'mine',
    filter: ['!', ['has', 'point_count']],
    paint: { 'circle-color': p.mine, 'circle-radius': 13, 'circle-stroke-color': p.pinStroke, 'circle-stroke-width': 2.5 },
  });
  map.addLayer({
    id: 'mine-count',
    type: 'symbol',
    source: 'mine',
    layout: {
      'text-field': ['to-string', ['coalesce', ['get', 'projects'], ['get', 'count']]],
      'text-font': FONT.bold,
      'text-size': 12,
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: { 'text-color': '#ffffff' },
  });
  label('mine-label', 'mine', p.label, 0, 13);

  map.addLayer({
    id: 'me',
    type: 'circle',
    source: 'me',
    paint: { 'circle-color': p.me, 'circle-radius': 7, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 },
  });
}

const TAPPABLE = ['mine-cluster', 'mine-pin', 'community-cluster', 'community-pin', 'crag-cluster', 'crag-pin'];

/**
 * MapLibre in a div. Pinch and one finger to move; no rotation or tilt, north stays up. The crags
 * are GeoJSON layers (not DOM markers), so hundreds stay smooth; a tap picks the nearest pin within
 * 22 px (a 44 px target) and a tap on a group zooms into it.
 */
export default function MapView(props: MapViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const live = useRef(props);
  live.current = props;
  const data = useRef({ mine: collection(props.mine), community: collection(props.community), crags: collection(props.crags), me: meCollection(props.me) });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const { initial, theme } = live.current;
    const fit = boundsOf(initial.fit ?? []);
    let started = false;
    let m: MlMap;
    try {
      m = new MlMap({
        container: el,
        style: mapStyle(theme, getLocale()),
        ...(fit
          ? { bounds: fit, fitBoundsOptions: { padding: 48, maxZoom: 13 } }
          : { center: initial.center ? [initial.center.lon, initial.center.lat] : [10, 45], zoom: initial.zoom ?? (initial.center ? 12 : 3) }),
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 0,
        maxZoom: 18,
        cooperativeGestures: false,
        fadeDuration: 150,
      });
    } catch (err) {
      live.current.onFail?.(err instanceof Error ? err.message : String(err));
      return;
    }
    map.current = m;
    // Bottom left: the floating buttons sit bottom right, in the thumb zone.
    m.addControl(new AttributionControl({ compact: true }), 'bottom-left');
    m.touchZoomRotate.disableRotation();
    m.keyboard.disableRotation();

    const timer = setTimeout(() => {
      if (!started) live.current.onFail?.('timeout');
    }, START_TIMEOUT_MS);

    const view = (): MapViewState => {
      const c = m.getCenter();
      const b = m.getBounds();
      return { center: { lat: c.lat, lon: c.lng }, zoom: m.getZoom(), bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] };
    };
    const ctrl: MapController = {
      fit: (points, animate = true) => {
        const b = boundsOf(points);
        if (b) m.fitBounds(b, { padding: 48, maxZoom: 13, animate });
      },
      flyTo: (p, zoom) => m.flyTo({ center: [p.lon, p.lat], zoom: zoom ?? Math.max(m.getZoom(), 12), essential: true }),
      zoomBy: (delta) => (delta > 0 ? m.zoomIn() : m.zoomOut()),
      view,
    };

    m.on('style.load', () => addOverlays(m, mapPalette(live.current.theme), data.current));
    m.on('load', () => {
      started = true;
      el.dataset.ready = 'true';
      // MapLibre opens the compact credit at start; on a phone it would cover the map: fold it.
      const credit = el.querySelector<HTMLDetailsElement>('.maplibregl-ctrl-attrib');
      credit?.removeAttribute('open');
      credit?.classList.remove('maplibregl-compact-show');
      clearTimeout(timer);
      live.current.onReady?.(ctrl);
      live.current.onView?.(view());
    });
    m.on('error', (e) => {
      // A missing tile is normal (offline, edge of the world); only a base map that never loads fails.
      const sourceId = (e as { sourceId?: string }).sourceId;
      if (!started && sourceId === 'openmaptiles') live.current.onFail?.(e.error?.message ?? 'map error');
    });
    m.on('moveend', () => live.current.onView?.(view()));

    m.on('click', (e) => {
      const r = 22;
      const feats = m.queryRenderedFeatures(
        [
          [e.point.x - r, e.point.y - r],
          [e.point.x + r, e.point.y + r],
        ],
        { layers: TAPPABLE.filter((id) => m.getLayer(id)) },
      );
      const hits = feats.map((f) => {
        const [lon, lat] = (f.geometry as Point).coordinates as [number, number];
        const pt = m.project([lon, lat]);
        return { x: pt.x, y: pt.y, f };
      });
      // The climber's own pins and the public betas win over catalog dots under the same finger.
      const own = nearestHit(e.point, hits.filter((h) => !h.f.layer.id.startsWith('crag')));
      const hit = own ?? nearestHit(e.point, hits);
      if (!hit) return;
      void tapFeature(m, hit.f);
    });
    for (const id of TAPPABLE) {
      m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''));
    }

    async function tapFeature(mm: MlMap, f: MapGeoJSONFeature) {
      const source = f.source as 'mine' | 'community' | 'crags';
      const [lon, lat] = (f.geometry as Point).coordinates as [number, number];
      if (f.properties.cluster) {
        const zoom = await (mm.getSource(source) as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id as number);
        mm.easeTo({ center: [lon, lat], zoom: Math.min(zoom + 0.5, 16) });
        return;
      }
      const id = String(f.properties.id);
      if (source === 'mine') live.current.onMine?.(id);
      else if (source === 'community') live.current.onCommunity?.(id);
      else live.current.onCrag?.(id);
    }

    return () => {
      clearTimeout(timer);
      map.current = null;
      m.remove();
    };
  }, []);

  // New theme: the whole style is rebuilt and the pins are added again on 'style.load'.
  useEffect(() => {
    const m = map.current;
    if (m) m.setStyle(mapStyle(props.theme, getLocale()), { diff: false });
  }, [props.theme]);

  useEffect(() => {
    data.current.mine = collection(props.mine);
    (map.current?.getSource('mine') as GeoJSONSource | undefined)?.setData(data.current.mine);
  }, [props.mine]);
  useEffect(() => {
    data.current.community = collection(props.community);
    (map.current?.getSource('community') as GeoJSONSource | undefined)?.setData(data.current.community);
  }, [props.community]);
  useEffect(() => {
    data.current.crags = collection(props.crags);
    (map.current?.getSource('crags') as GeoJSONSource | undefined)?.setData(data.current.crags);
  }, [props.crags]);
  useEffect(() => {
    data.current.me = meCollection(props.me);
    (map.current?.getSource('me') as GeoJSONSource | undefined)?.setData(data.current.me);
  }, [props.me]);

  return <div ref={box} className={`chalk-map ${props.className ?? ''}`} role="region" aria-label={props.ariaLabel} />;
}
