// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ChalkNotes document model.
 *
 * The project document is the single source of truth: the canvas only renders it.
 * Every change to these types needs a SCHEMA_VERSION bump and a migration step
 * (see migrations.ts). Fields marked [F2], [F3] or [Brainstorm] belong to later
 * phases: they are documented here so the shape can grow without rewrites.
 */

export const SCHEMA_VERSION = 18 as const;

/** Stable identifier from crypto.randomUUID(). Never reused, never changed. */
export type ID = string;
/** ISO-8601 timestamp (new Date().toISOString()). */
export type ISODate = string;

/**
 * Normalized point in [0..1] relative to the background box
 * (x: left → right, y: top → bottom). Independent of photo resolution and zoom,
 * and still valid when switching between photo and blueprint.
 */
export interface NPoint {
  x: number;
  y: number;
}

/* ─────────────────────────── Project ─────────────────────────── */

/** v2 removed 'multipitch' (migrated to 'lead'). [F3] multi-pitch returns with pitches. */
export type ClimbStyle = 'boulder' | 'lead';

export interface ProjectMeta {
  /** Route or boulder name. */
  name: string;
  /**
   * Picked from the scale of the style (src/model/grades.ts): French for lead ("7b+"),
   * Fontainebleau for boulder ("7A+"). Older free-text grades are kept as they are.
   */
  grade?: string;
  style: ClimbStyle;
  /** v4. Tag: the climbing area ("Arco", "Fontainebleau"). Groups projects. */
  area?: string;
  /** Tag: the crag or boulder spot ("Massone", "Bas Cuvier"). Groups projects. */
  crag?: string;
  /** Free text, not a tag. */
  sector?: string;
  /**
   * v7. Where the route is in a crag catalog, picked from a search when the project is created or
   * edited. The text fields above stay the ones shown and filtered on; this is the stable link.
   */
  location?: ProjectLocation;
  /** v11. The picture of the project in lists and in the diary. Missing = the drawing of the wall. */
  cover?: ProjectCover;
  // [F3] eightANuUrl?: string
}

/**
 * v11. The project's picture: a photo of its own (a Blob in the Dexie `images` table, like the wall
 * photo, small: long side ≤ COVER_SIDE) or an emoji. Without one, lists draw the wall.
 */
export type ProjectCover = { kind: 'photo'; imageId: ID; width: number; height: number } | { kind: 'emoji'; emoji: string };

/**
 * Crag catalogs a record can come from. 'osm': OpenStreetMap climbing data (ODbL), id like
 * "node/123", "way/45", "relation/678". 'openbeta': OpenBeta (CC0), id = its uuid.
 * [Phase 5] 'chalknotes': our shared catalog (imported records and user additions). Its records keep
 * the OSM/OpenBeta ids they were imported from, so the refs stored today map onto it.
 */
export type CatalogSource = 'osm' | 'openbeta';

/** 'area': a region or a crag with sectors. 'crag': a crag, sector, wall or boulder. 'route': a route or boulder problem. */
export type PlaceKind = 'area' | 'crag' | 'route';

/** A pointer to one record of a crag catalog, with the name it had when it was picked. */
export interface CatalogRef {
  source: CatalogSource;
  id: string;
  kind: PlaceKind;
  name: string;
}

export interface ProjectLocation {
  /**
   * The picked record first, then its parents, nearest first: route → sector → crag → area.
   * The first entry is not a route when the route itself was missing from the catalog (its name is
   * then only `meta.name`). Empty when nothing was found and only the position was saved.
   */
  refs: CatalogRef[];
  /** WGS84 degrees, of the crag or route: never the climber's home. */
  lat?: number;
  lon?: number;
  /**
   * 'catalog': the coordinates of the picked record. 'device': the phone's position, saved at the
   * crag. 'map' (v15): a pin the climber dropped on the map because the crag was in no catalog.
   */
  coordsFrom?: 'catalog' | 'device' | 'map';
}

/**
 * v18. The public beta a project was saved from. `author` goes away once that profile no longer
 * exists on the server (`dropAuthors`), the rest stays.
 */
export interface ProjectOrigin {
  betaId: ID;
  author?: string;
  at: ISODate;
}

export interface Project {
  schemaVersion: typeof SCHEMA_VERSION;
  id: ID;
  createdAt: ISODate;
  updatedAt: ISODate;
  meta: ProjectMeta;
  background: Background;
  /**
   * Several betas on the same wall. This prepares forks and side-by-side
   * comparison without a migration. The MVP UI manages exactly one.
   */
  betas: Beta[];
  activeBetaId: ID;
  /** v3: climbing days on this project, oldest first. */
  sessions: Session[];
  /**
   * v9. Colours of the left and right side on this route (a photo of a blue wall wants other
   * colours than the paper sheet). Missing = the device defaults of Profile › Settings.
   */
  limbColors?: LimbColors;
  // [Brainstorm] conditions? (per session), pitches?
  /** v18. Saved from a public beta of the community; stays with copies and backups. */
  origin?: ProjectOrigin;
}

/** Colours a side can take: strong enough on the paper sheet and on a black-and-white photo. */
export const LIMB_PALETTE = ['blue', 'orange', 'green', 'purple', 'red', 'teal', 'pink'] as const;
export type LimbColorName = (typeof LIMB_PALETTE)[number];

/** The two sides' colours. Always different. */
export interface LimbColors {
  left: LimbColorName;
  right: LimbColorName;
}

/* ─────────────────────────── Background ─────────────────────────── */

export type BackgroundMode = 'photo' | 'blueprint';

export interface Background {
  /** What is rendered now. Switching mode loses nothing. */
  mode: BackgroundMode;
  /** width / height, fixed at creation: every NPoint relies on it. */
  aspectRatio: number;
  photo?: PhotoSource;
  blueprint: BlueprintStyle;
}

export interface PhotoSource {
  /** Key in the Dexie `images` table (Blob). The image is never inside the document. */
  imageId: ID;
  /** Pixel size after the downscale done at import. */
  width: number;
  height: number;
  adjust: PhotoAdjustments;
}

/** Non-destructive: the stored image is never modified. */
export interface PhotoAdjustments {
  /** Default true: colored markers stand out on the rock. */
  grayscale: boolean;
  /** -100..100, default +30. */
  contrast: number;
  /** -1..1, default 0. */
  brightness: number;
}

export type BlueprintPattern = 'grid' | 'dots' | 'blank';

/**
 * (v12) The rock of the route, drawn on the blueprint as a tint of the paper and a very light
 * texture (granite speckles, gneiss bands, limestone cracks, the blue-grey streaks of a Céüse-like
 * yellow wall, conglomerate pebbles, sandy blotches). Decorative only. v13 added 'conglomerate'.
 */
export const ROCK_KINDS = ['granite', 'gneiss', 'limestone', 'limestoneRed', 'limestoneYellow', 'conglomerate', 'boulders'] as const;
export type RockKind = (typeof ROCK_KINDS)[number];

export interface BlueprintStyle {
  pattern: BlueprintPattern;
  /** Fraction of the background width (0.05 = 20 columns). */
  cellSize: number;
  /**
   * (v6) Draw the sides of the route: two rock edges with hatching and the ground line.
   * Decorative only, they do not claim to match the real wall; the shape comes from the project id.
   */
  sides: boolean;
  /** (v12) Rock tint and texture of the sheet; missing = plain paper. */
  rock?: RockKind;
}

/* ─────────────────────────── Beta and layers ─────────────────────────── */

/** [Brainstorm] later: 'trad' | 'body'. */
export type LayerKind = 'movement' | 'tactics' | 'crux';

export interface Layer {
  kind: LayerKind;
  visible: boolean;
  /** When true, nothing can be placed or dragged on this layer. */
  locked: boolean;
  /** 0..1 */
  opacity: number;
}

export type NumberingMode = 'auto' | 'manual';

export interface Beta {
  id: ID;
  /** "Il mio beta"; later e.g. "Beta per bassi". */
  name: string;
  /** Array order = drawing order (z-order). */
  layers: Layer[];
  /** Layer 'movement'. */
  nodes: BetaNode[];
  /** Layers 'tactics' and 'crux'. */
  markers: Marker[];
  numbering: NumberingMode;
  // [Brainstorm] authorMorphology?: { heightCm?: number; apeIndexCm?: number; style?: 'static' | 'dynamic' }
}

/* ─────────────────────────── Movement nodes ─────────────────────────── */

/** Left/right hand, left/right foot. */
export type Limb = 'LH' | 'RH' | 'LF' | 'RF';

export type HoldType =
  | 'generic' // default: place first, choose the type later
  | 'jug' // maniglia (v5)
  | 'crimp' // tacca
  | 'microcrimp' // microtacca (v8)
  | 'sloper' // svaso
  | 'pinch' // pinza
  | 'knob' // funghetto / gnocco / patata (v8)
  | 'pocket' // buco
  | 'two-finger-pocket' // bidito (v5)
  | 'three-finger-pocket' // tridito (v5)
  | 'sidepull' // verticale / laterale
  | 'gaston' // spallata (v8)
  | 'undercling' // rovescio
  | 'crack' // fessura / incastro di mano (v8): the hand jam
  | 'finger-jam' // incastro di dita (v14)
  | 'fist-jam' // incastro di pugno (v14)
  | 'smear' // spalmo / appoggio (feet)
  | 'heel-hook' // tallonaggio (feet only in the UI)
  | 'toe-hook' // aggancio di punta (feet only in the UI)
  | 'foot-jam' // incastro di piede (v14, feet only in the UI)
  | 'knee-bar'; // incastro di ginocchio (v14, feet only in the UI: the leg of that side)

export interface BetaNode {
  id: ID;
  limb: Limb;
  hold: HoldType;
  pos: NPoint;
  /** Move number ≥ 1. Several nodes can share a move (hand and foot together). */
  move: number;
  /**
   * (v8) Matched hold: the other hand joins this hold at move `match` (> move).
   * (v16) On a foot it is a foot swap: the other foot takes the hold over at move `match`.
   * The node then belongs to both limbs' paths: `limb` at `move`, its partner at `match`.
   */
  match?: number;
  /** Micro-note, about 140 characters at most. */
  note?: string;
  createdAt: ISODate;
  // [F2] holdMs?: number  (duration in playback)
  // [Brainstorm] body?: 'drop-knee' | 'flag' | 'cross' | 'kneebar' | 'gaston' | 'dyno'; mediaId?: ID
}

/* ─────────────────────────── Tactical and crux markers ─────────────────────────── */

/** v10 added 'anchor' (the chain / lower-off at the top of a route). */
export type TacticalKind = 'clip' | 'rest' | 'breath' | 'anchor';
/** v9 added 'crux' (the key section, drawn as a key). */
export type CruxKind = 'fall' | 'crux' | 'note';

interface MarkerBase {
  id: ID;
  pos: NPoint;
  note?: string;
  createdAt: ISODate;
}

export interface TacticalMarker extends MarkerBase {
  layer: 'tactics';
  kind: TacticalKind;
  /** Place in the sequence: after move N (F2 playback: 1 → 2 → Clip → 3 → Breath). */
  afterMove?: number;
}

export interface CruxMarker extends MarkerBase {
  layer: 'crux';
  /** 'fall' = frequent fall point, 'crux' = the key section, 'note' = technical note on the section. */
  kind: CruxKind;
  /** Move it refers to. */
  move?: number;
}

export type Marker = TacticalMarker | CruxMarker;

/* ─────────────────────────── Sessions and attempts (v3) ─────────────────────────── */

/** One climbing day on the project. At most one session per local calendar day. */
export interface Session {
  id: ID;
  /** Local calendar day, "YYYY-MM-DD": the key that groups attempts by day. */
  day: string;
  startedAt: ISODate;
  note?: string;
  /** v11. Voice notes of the day, oldest first. */
  voiceNotes?: VoiceNote[];
  /** Oldest first: "Tentativo 4" is attempts[3]. */
  attempts: Attempt[];
}

/**
 * v11. A voice note recorded on the diary page of a day. The sound is a Blob in the Dexie `audio`
 * table (never inside the document); only the export file embeds it (base64, under `assets`).
 */
export interface VoiceNote {
  id: ID;
  /** Key in the Dexie `audio` table. */
  audioId: ID;
  /** Measured while recording: some recorders (WebM) write no duration in the file. */
  durationMs: number;
  createdAt: ISODate;
}

export type AttemptResult = 'fall' | 'send';

/** 'other' is a reason the climber did not name; one they wrote is in `ownReasons`. */
export type FallReason = 'foot-slip' | 'missed-hold' | 'pump' | 'sequence' | 'head' | 'other';

export interface Attempt {
  id: ID;
  at: ISODate;
  result: AttemptResult;
  /** Beta that was being tried. */
  betaId: ID;
  /**
   * Hold the climber fell from: the stable link. The move number is derived from
   * it, so renumbering the moves keeps the attempt right.
   */
  fellAtNodeId?: ID;
  /** Move number when the attempt was logged: used only if that node is deleted. */
  fellAtMove?: number;
  /** v17. Why the climber fell: a fall can have several causes (was one `reason`). */
  reasons?: FallReason[];
  /** v17. Causes in the climber's own words, next to the listed ones. */
  ownReasons?: string[];
  note?: string;
}

/* ─────────────────────────── Export file ─────────────────────────── */

export const FILE_FORMAT = 'chalknotes' as const;

export interface ChalkNotesFile {
  format: typeof FILE_FORMAT;
  schemaVersion: number;
  exportedAt: ISODate;
  project: Project;
  /** Self-contained file: the photos (wall and cover) and the voice notes travel with it, by ID. */
  assets: Record<ID, { mime: string; base64: string }>;
}
