// SPDX-License-Identifier: MPL-2.0
import type { LatLon } from '../../catalog/types';

/** West, south, east, north in degrees. */
export type BBox = [number, number, number, number];

/** A point drawn on the map: a crag of the climber's (with its number of projects) or of the catalog. */
export interface MapPoint {
  id: string;
  lat: number;
  lon: number;
  label: string;
  /** Projects at this crag (own crags only). */
  count?: number;
}

export interface MapViewState {
  center: LatLon;
  zoom: number;
  bounds: BBox;
}

const KM_PER_DEG = 111.32;

/**
 * The box around some points, at least `minSpanKm` wide and high so one crag alone is shown with
 * its valley around it instead of a single boulder.
 */
export function boundsOf(points: LatLon[], minSpanKm = 6): BBox | null {
  if (!points.length) return null;
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const p of points) {
    w = Math.min(w, p.lon);
    e = Math.max(e, p.lon);
    s = Math.min(s, p.lat);
    n = Math.max(n, p.lat);
  }
  const midLat = (s + n) / 2;
  const k = Math.max(Math.cos((midLat * Math.PI) / 180), 0.01);
  const minLat = minSpanKm / KM_PER_DEG;
  const minLon = minLat / k;
  if (n - s < minLat) {
    const c = (n + s) / 2;
    s = c - minLat / 2;
    n = c + minLat / 2;
  }
  if (e - w < minLon) {
    const c = (e + w) / 2;
    w = c - minLon / 2;
    e = c + minLon / 2;
  }
  return [w, Math.max(s, -85), e, Math.min(n, 85)];
}

/** The point closest to a tap (screen pixels), among those within `radius` px: 22 px = a 44 px target. */
export function nearestHit<T extends { x: number; y: number }>(tap: { x: number; y: number }, hits: T[], radius = 22): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const h of hits) {
    const d = Math.hypot(h.x - tap.x, h.y - tap.y);
    if (d <= radius && d < bestD) {
      best = h;
      bestD = d;
    }
  }
  return best;
}

/**
 * Links that open the same spot elsewhere: the satellite view of the phone's map app (no key and no
 * cost for us), and OpenClimbing to add a crag that is missing from OpenStreetMap.
 */
export function satelliteUrl({ lat, lon }: LatLon, apple = isApple()): string {
  const ll = `${lat.toFixed(5)},${lon.toFixed(5)}`;
  return apple
    ? `https://maps.apple.com/?ll=${ll}&z=17&t=k`
    : `https://www.google.com/maps/@?api=1&map_action=map&center=${ll}&zoom=17&basemap=satellite`;
}

export const openClimbingUrl = ({ lat, lon }: LatLon, zoom = 16): string =>
  `https://openclimbing.org/#${Math.round(zoom)}/${lat.toFixed(5)}/${lon.toFixed(5)}`;

export const theCragSearchUrl = (query: string): string =>
  `https://www.thecrag.com/en/climbing/world/search?S=${encodeURIComponent(query.trim())}`;

/** UKClimbing's logbook map, searched by name (Europe's well-known crags are well covered). */
export const ukcSearchUrl = (query: string): string =>
  `https://www.ukclimbing.com/logbook/map/?q=${encodeURIComponent(query.trim())}`;

function isApple(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
}

/** Whether the device can draw the map (WebGL). Without it the sketch map is shown. */
export function canDrawMap(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}
