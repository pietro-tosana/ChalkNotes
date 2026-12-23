// SPDX-License-Identifier: AGPL-3.0-only
import type { CatalogPlace } from '../../catalog/types';
import type { Project } from '../../model/types';

/**
 * The stylised map of Explore: one pin per crag, placed with a simple local projection fitted to
 * the pins. Pure, so it is unit-tested; the SVG is in ProjectMap.tsx.
 */

export interface MapPin {
  key: string;
  /** Crag name shown next to the pin. */
  label: string;
  /** Area and crag tags of its projects, to open them in My projects. */
  area: string;
  crag: string;
  lat: number;
  lon: number;
  projects: Project[];
}

export interface PlacedPin extends MapPin {
  x: number;
  y: number;
}

export interface MapLayout {
  pins: PlacedPin[];
  /** Scale bar: its length in px and what it measures. */
  scale: { px: number; label: string };
}

const KM_PER_DEG = 111.32;

/** Groups the projects that have coordinates by crag: same catalog crag, or same crag tag within 1 km. */
export function mapPins(list: Project[]): { pins: MapPin[]; unplaced: number } {
  const pins: MapPin[] = [];
  let unplaced = 0;
  for (const p of list) {
    const loc = p.meta.location;
    if (loc?.lat === undefined || loc.lon === undefined) {
      unplaced++;
      continue;
    }
    const crag = loc.refs.find((r) => r.kind !== 'route');
    const label = p.meta.crag?.trim() || crag?.name || p.meta.area?.trim() || p.meta.name;
    // Same catalog crag, or same name less than 1 km away (typed by hand, or found in both catalogs).
    const key = crag ? `${crag.source}:${crag.id}` : `tag:${label.toLowerCase()}:${pins.length}`;
    const same = pins.find((pin) => (crag && pin.key === key) || (pin.label.toLowerCase() === label.toLowerCase() && km(pin, loc as LatLon) < 1));
    if (same) {
      const n = same.projects.length;
      same.lat = (same.lat * n + loc.lat) / (n + 1);
      same.lon = (same.lon * n + loc.lon) / (n + 1);
      same.projects.push(p);
    } else {
      pins.push({ key, label, area: p.meta.area?.trim() ?? '', crag: p.meta.crag?.trim() ?? '', lat: loc.lat, lon: loc.lon, projects: [p] });
    }
  }
  return { pins, unplaced };
}

type LatLon = { lat: number; lon: number };

/** A catalog crag this close to one of the climber's pins is that pin. */
const SAME_CRAG_KM = 0.25;

/**
 * The catalog's crags where the climber has no project yet (green dots next to the rust pins):
 * not the crag of any project, and not right under one of the pins (typed by hand, or a pin on the map).
 */
export function otherCrags(places: Iterable<CatalogPlace>, pins: MapPin[], list: Project[]): CatalogPlace[] {
  // The pin's own crag (as in `mapPins`): the area above it keeps its dot.
  const linked = new Set(
    list.flatMap((p) => {
      const crag = p.meta.location?.refs.find((r) => r.kind !== 'route');
      return crag ? [`${crag.source}:${crag.id}`] : [];
    }),
  );
  const out: CatalogPlace[] = [];
  for (const p of places) {
    if (p.lat === undefined || p.lon === undefined || linked.has(`${p.source}:${p.id}`)) continue;
    const at = { lat: p.lat, lon: p.lon };
    if (!pins.some((pin) => km(pin, at) < SAME_CRAG_KM)) out.push(p);
  }
  return out;
}

function km(a: LatLon, b: LatLon): number {
  const k = Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot((a.lat - b.lat) * KM_PER_DEG, (a.lon - b.lon) * KM_PER_DEG * k);
}

/**
 * Fits the pins in a width × height box with a margin (equirectangular, corrected for latitude,
 * same scale on both axes). A lone pin, or pins a few hundred metres apart, get at least
 * `minSpanKm` around them so the map does not zoom on a single boulder.
 */
export function layoutPins(pins: MapPin[], width: number, height: number, margin = 36, minSpanKm = 8): MapLayout {
  if (!pins.length) return { pins: [], scale: { px: 0, label: '' } };
  const lat0 = pins.reduce((s, p) => s + p.lat, 0) / pins.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  // Kilometres east and north of the first pin.
  const xs = pins.map((p) => (p.lon - pins[0]!.lon) * KM_PER_DEG * k);
  const ys = pins.map((p) => (p.lat - pins[0]!.lat) * KM_PER_DEG);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, minSpanKm);
  const spanY = Math.max(maxY - minY, minSpanKm * (height / width));
  const pxPerKm = Math.min((width - 2 * margin) / spanX, (height - 2 * margin) / spanY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const placed = pins.map((p, i) => ({
    ...p,
    x: width / 2 + (xs[i]! - cx) * pxPerKm,
    y: height / 2 - (ys[i]! - cy) * pxPerKm,
  }));
  return { pins: placed, scale: scaleBar(pxPerKm, width / 4) };
}

/** A round length (1, 2, 5 × 10ⁿ km) close to `maxPx` on screen. */
export function scaleBar(pxPerKm: number, maxPx: number): { px: number; label: string } {
  const target = maxPx / pxPerKm;
  const pow = 10 ** Math.floor(Math.log10(target));
  const nice = [5, 2, 1].map((m) => m * pow).find((v) => v <= target) ?? pow;
  return { px: nice * pxPerKm, label: nice >= 1 ? `${nice} km` : `${Math.round(nice * 1000)} m` };
}
