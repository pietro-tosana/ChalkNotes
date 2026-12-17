// SPDX-License-Identifier: MPL-2.0
import type { StyleSpecification, LayerSpecification, ExpressionSpecification } from 'maplibre-gl';
import type { Theme } from '../../store/prefs';

/**
 * The real map of Explore and of "Where › On the map": OpenFreeMap vector tiles (OpenStreetMap
 * data in the OpenMapTiles schema, free, no key) with a shaded relief from the Terrain Tiles on
 * AWS (free, no key), drawn in the "Rifugio" colours: warm paper by day, the night blueprint of
 * the wall by night. Paths and tracks stand out (the approach), roads stay quiet.
 * Pure: unit-tested, and the same style on every device.
 */

export const OPENFREEMAP_TILEJSON = 'https://tiles.openfreemap.org/planet';
export const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const NATURAL_EARTH_RELIEF = 'https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png';
export const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

/** Every host the map reads from: the service worker caches these (vite.config.ts). */
export const MAP_HOSTS = ['tiles.openfreemap.org', 's3.amazonaws.com'] as const;

const OSM_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
const TERRAIN_ATTRIBUTION =
  '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Relief: Terrain Tiles (SRTM, EU-DEM © Copernicus, GMTED and others)</a>';

export const FONT = { regular: ['Noto Sans Regular'], bold: ['Noto Sans Bold'], italic: ['Noto Sans Italic'] };

export interface MapPalette {
  land: string;
  wood: string;
  grass: string;
  rock: string;
  ice: string;
  water: string;
  waterway: string;
  town: string;
  building: string;
  roadCasing: string;
  road: string;
  majorCasing: string;
  major: string;
  path: string;
  track: string;
  boundary: string;
  label: string;
  labelSoft: string;
  waterLabel: string;
  halo: string;
  shadow: string;
  highlight: string;
  accentShade: string;
  /** The climber's own crags (rust, as the progress colour of the app). */
  mine: string;
  /** Crags from the catalog (forest green, the action colour). */
  crag: string;
  pinStroke: string;
  onPin: string;
  me: string;
}

/** Day: the linen page of the app, sage woods, slate water, brown dashed paths. */
export const LIGHT_MAP: MapPalette = {
  land: '#f3ecdd',
  wood: '#dfe4cc',
  grass: '#ebe8d2',
  rock: '#e4dacb',
  ice: '#fbfaf6',
  water: '#bfd2d8',
  waterway: '#9fbac4',
  town: '#ebe1cf',
  building: '#ddd1bc',
  roadCasing: '#d6c8ae',
  road: '#fffaf0',
  majorCasing: '#c4ad86',
  major: '#f8e8c6',
  path: '#8a5a3a',
  track: '#9b7d5c',
  boundary: '#a3937b',
  label: '#2f2a23',
  labelSoft: '#6f675a',
  waterLabel: '#3f5f6e',
  halo: '#f6f1e7',
  shadow: '#5b4a36',
  highlight: '#fffaf0',
  accentShade: '#8a7356',
  mine: '#b5532a',
  crag: '#2f5d46',
  pinStroke: '#fffdf8',
  onPin: '#ffffff',
  me: '#1f5fbf',
};

/** Night: the slate blueprint of the wall, pale ink, the relief in deep blue-grey. */
export const DARK_MAP: MapPalette = {
  land: '#1d232b',
  wood: '#1f2a28',
  grass: '#222a2c',
  rock: '#272c33',
  ice: '#2b323b',
  water: '#122030',
  waterway: '#2c4a63',
  town: '#232a33',
  building: '#2c343f',
  roadCasing: '#1d232b',
  road: '#3a4656',
  majorCasing: '#1d232b',
  major: '#566479',
  path: '#c9a27a',
  track: '#a88e6f',
  boundary: '#5d6b7e',
  label: '#e3e9f1',
  labelSoft: '#a9b4c3',
  waterLabel: '#8fb1c9',
  halo: '#1d232b',
  shadow: '#05080c',
  highlight: '#3e4a5a',
  accentShade: '#0e1319',
  mine: '#e2804f',
  crag: '#74b590',
  pinStroke: '#1d232b',
  onPin: '#0f1d16',
  me: '#6ea8ff',
};

export const mapPalette = (theme: Theme): MapPalette => (theme === 'dark' ? DARK_MAP : LIGHT_MAP);

const lines: ExpressionSpecification = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
const polys: ExpressionSpecification = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
const nameField: ExpressionSpecification = ['coalesce', ['get', 'name:latin'], ['get', 'name']];
/** Countries and cities in the climber's language; valleys, villages and peaks keep their local names. */
const localName = (lang: string): ExpressionSpecification => ['coalesce', ['get', `name:${lang}`], nameField];
const zoomed = (stops: number[]): ExpressionSpecification => ['interpolate', ['exponential', 1.4], ['zoom'], ...stops];

function baseLayers(p: MapPalette, lang: string): LayerSpecification[] {
  const v = { source: 'openmaptiles' } as const;
  return [
    { id: 'land', type: 'background', paint: { 'background-color': p.land } },
    // Natural Earth shaded relief at world and country scale, before the DEM takes over.
    { id: 'relief-world', type: 'raster', source: 'ne2', maxzoom: 7, paint: { 'raster-opacity': 0.35, 'raster-saturation': -0.8 } },
    {
      id: 'landcover-wood',
      type: 'fill',
      ...v,
      'source-layer': 'landcover',
      filter: ['all', polys, ['==', ['get', 'class'], 'wood']],
      paint: { 'fill-color': p.wood, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0, 10, 1] },
    },
    {
      id: 'landcover-grass',
      type: 'fill',
      ...v,
      'source-layer': 'landcover',
      filter: ['all', polys, ['match', ['get', 'class'], ['grass', 'farmland'], true, false]],
      paint: { 'fill-color': p.grass, 'fill-opacity': 0.7 },
    },
    {
      id: 'landcover-rock',
      type: 'fill',
      ...v,
      'source-layer': 'landcover',
      filter: ['all', polys, ['match', ['get', 'class'], ['rock', 'sand'], true, false]],
      paint: { 'fill-color': p.rock },
    },
    {
      id: 'landcover-ice',
      type: 'fill',
      ...v,
      'source-layer': 'landcover',
      filter: ['all', polys, ['==', ['get', 'class'], 'ice']],
      paint: { 'fill-color': p.ice },
    },
    {
      id: 'landuse-town',
      type: 'fill',
      ...v,
      'source-layer': 'landuse',
      filter: ['all', polys, ['match', ['get', 'class'], ['residential', 'suburb', 'neighbourhood', 'commercial', 'industrial'], true, false]],
      paint: { 'fill-color': p.town, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 14, 0.5] },
    },
    {
      id: 'hillshade',
      type: 'hillshade',
      source: 'terrain',
      minzoom: 5,
      paint: {
        'hillshade-shadow-color': p.shadow,
        'hillshade-highlight-color': p.highlight,
        'hillshade-accent-color': p.accentShade,
        'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, 0.25, 11, 0.45, 15, 0.35],
      },
    },
    { id: 'water', type: 'fill', ...v, 'source-layer': 'water', filter: ['all', polys, ['!=', ['get', 'brunnel'], 'tunnel']], paint: { 'fill-color': p.water } },
    {
      id: 'waterway',
      type: 'line',
      ...v,
      'source-layer': 'waterway',
      filter: lines,
      paint: { 'line-color': p.waterway, 'line-width': zoomed([8, 0.5, 14, 1.6, 18, 4]) },
    },
    { id: 'building', type: 'fill', ...v, 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': p.building } },
    {
      id: 'boundary-country',
      type: 'line',
      ...v,
      'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': p.boundary, 'line-width': zoomed([3, 0.8, 10, 2]), 'line-dasharray': [3, 2] },
    },
    {
      id: 'boundary-region',
      type: 'line',
      ...v,
      'source-layer': 'boundary',
      minzoom: 6,
      filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': p.boundary, 'line-width': 0.8, 'line-dasharray': [1, 2], 'line-opacity': 0.7 },
    },
    // Roads: quiet casings, paper fill. Motorways and main roads first, then the minor ones.
    {
      id: 'road-minor-casing',
      type: 'line',
      ...v,
      'source-layer': 'transportation',
      minzoom: 12,
      filter: ['all', lines, ['match', ['get', 'class'], ['minor', 'service'], true, false]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': p.roadCasing, 'line-width': zoomed([12, 1.5, 16, 6, 19, 16]) },
    },
    {
      id: 'road-minor',
      type: 'line',
      ...v,
      'source-layer': 'transportation',
      minzoom: 10,
      filter: ['all', lines, ['match', ['get', 'class'], ['minor', 'service'], true, false]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': p.road, 'line-width': zoomed([10, 0.6, 16, 4, 19, 13]) },
    },
    {
      id: 'road-major-casing',
      type: 'line',
      ...v,
      'source-layer': 'transportation',
      minzoom: 6,
      filter: ['all', lines, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': p.majorCasing, 'line-width': zoomed([6, 1, 10, 2.5, 16, 10, 19, 22]) },
    },
    {
      id: 'road-major',
      type: 'line',
      ...v,
      'source-layer': 'transportation',
      minzoom: 6,
      filter: ['all', lines, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': p.major, 'line-width': zoomed([6, 0.5, 10, 1.5, 16, 7, 19, 18]) },
    },
    // The approach: tracks and footpaths dashed in brown, visible from zoom 12.
    {
      id: 'track',
      type: 'line',
      ...v,
      'source-layer': 'transportation',
      minzoom: 11,
      filter: ['all', lines, ['==', ['get', 'class'], 'track']],
      paint: { 'line-color': p.track, 'line-width': zoomed([11, 0.8, 16, 2, 19, 3.5]), 'line-dasharray': [3, 1.5] },
    },
    {
      id: 'path',
      type: 'line',
      ...v,
      'source-layer': 'transportation',
      minzoom: 12,
      filter: ['all', lines, ['==', ['get', 'class'], 'path']],
      paint: { 'line-color': p.path, 'line-width': zoomed([12, 0.8, 16, 1.8, 19, 3]), 'line-dasharray': [2, 1.5] },
    },
    // Labels: peaks (with height), water, villages, towns, cities, countries.
    {
      id: 'label-water',
      type: 'symbol',
      ...v,
      'source-layer': 'water_name',
      minzoom: 8,
      layout: { 'text-field': nameField, 'text-font': FONT.italic, 'text-size': 12, 'text-max-width': 6 },
      paint: { 'text-color': p.waterLabel, 'text-halo-color': p.halo, 'text-halo-width': 1.2 },
    },
    {
      id: 'label-peak',
      type: 'symbol',
      ...v,
      'source-layer': 'mountain_peak',
      minzoom: 11,
      filter: ['has', 'name'],
      layout: {
        'text-field': ['case', ['has', 'ele'], ['concat', nameField, '\n', ['to-string', ['get', 'ele']], ' m'], nameField],
        'text-font': FONT.italic,
        'text-size': 11,
        'text-max-width': 8,
        'text-anchor': 'top',
      },
      paint: { 'text-color': p.labelSoft, 'text-halo-color': p.halo, 'text-halo-width': 1.4 },
    },
    {
      id: 'label-village',
      type: 'symbol',
      ...v,
      'source-layer': 'place',
      minzoom: 10,
      filter: ['match', ['get', 'class'], ['village', 'hamlet', 'suburb'], true, false],
      layout: { 'text-field': nameField, 'text-font': FONT.regular, 'text-size': zoomed([10, 11, 15, 14]), 'text-max-width': 8 },
      paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
    },
    {
      id: 'label-town',
      type: 'symbol',
      ...v,
      'source-layer': 'place',
      minzoom: 7,
      filter: ['==', ['get', 'class'], 'town'],
      layout: { 'text-field': nameField, 'text-font': FONT.regular, 'text-size': zoomed([7, 11, 12, 15]), 'text-max-width': 8 },
      paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
    },
    {
      id: 'label-city',
      type: 'symbol',
      ...v,
      'source-layer': 'place',
      minzoom: 4,
      filter: ['==', ['get', 'class'], 'city'],
      layout: { 'text-field': localName(lang), 'text-font': FONT.bold, 'text-size': zoomed([4, 11, 10, 17]), 'text-max-width': 8 },
      paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.6 },
    },
    {
      id: 'label-country',
      type: 'symbol',
      ...v,
      'source-layer': 'place',
      maxzoom: 8,
      filter: ['==', ['get', 'class'], 'country'],
      layout: { 'text-field': localName(lang), 'text-font': FONT.bold, 'text-size': zoomed([2, 10, 6, 15]), 'text-max-width': 7 },
      paint: { 'text-color': p.labelSoft, 'text-halo-color': p.halo, 'text-halo-width': 1.6 },
    },
  ];
}

/** The base style: no pins (MapView adds the crags as GeoJSON sources on top). */
export function mapStyle(theme: Theme, lang = 'en'): StyleSpecification {
  const p = mapPalette(theme);
  return {
    version: 8,
    glyphs: OPENFREEMAP_GLYPHS,
    sources: {
      openmaptiles: { type: 'vector', url: OPENFREEMAP_TILEJSON, attribution: OSM_ATTRIBUTION },
      ne2: { type: 'raster', tiles: [NATURAL_EARTH_RELIEF], tileSize: 256, maxzoom: 6 },
      terrain: {
        type: 'raster-dem',
        tiles: [TERRAIN_TILES],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 15,
        attribution: TERRAIN_ATTRIBUTION,
      },
    },
    layers: baseLayers(p, lang),
  };
}
