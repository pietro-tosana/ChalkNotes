import type { Background, NPoint } from './types';

/**
 * World space: the background box is WORLD_WIDTH units wide and
 * WORLD_WIDTH / aspectRatio tall, with (0,0) at its top-left corner.
 * The stored document only knows normalized points; world units exist so the
 * canvas has a stable size to draw in, independent of the screen.
 */
export const WORLD_WIDTH = 1000;

export interface Size {
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}
export interface Rect extends Point, Size {}

/** Stage transform: screen = world * scale + (x, y). */
export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

export function boxSize(aspectRatio: number): Size {
  return { width: WORLD_WIDTH, height: WORLD_WIDTH / aspectRatio };
}

export function toWorld(p: NPoint, aspectRatio: number): Point {
  const box = boxSize(aspectRatio);
  return { x: p.x * box.width, y: p.y * box.height };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** World point → normalized point, clamped inside the box. */
export function toNormalized(p: Point, aspectRatio: number): NPoint {
  const box = boxSize(aspectRatio);
  return { x: clamp01(p.x / box.width), y: clamp01(p.y / box.height) };
}

/** Whether a world point falls inside the background box. */
export function insideBox(p: Point, aspectRatio: number): boolean {
  const box = boxSize(aspectRatio);
  return p.x >= 0 && p.y >= 0 && p.x <= box.width && p.y <= box.height;
}

export function screenToWorld(p: Point, v: Viewport): Point {
  return { x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale };
}

/**
 * Where the photo is drawn in world space. It fills the box when the aspect
 * ratios match (the normal case: the box takes the photo ratio when the beta is
 * still empty), otherwise it is letterboxed ("contain") and centered.
 */
export function photoRect(bg: Pick<Background, 'aspectRatio' | 'photo'>): Rect | null {
  if (!bg.photo) return null;
  const box = boxSize(bg.aspectRatio);
  const k = Math.min(box.width / bg.photo.width, box.height / bg.photo.height);
  const width = bg.photo.width * k;
  const height = bg.photo.height * k;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

export interface ScaleLimits {
  min: number;
  max: number;
}

/** Viewport that shows the whole box centered in the stage, with a margin in px. */
export function fitViewport(stage: Size, box: Size, margin = 16): Viewport {
  const w = Math.max(1, stage.width - margin * 2);
  const h = Math.max(1, stage.height - margin * 2);
  const scale = Math.min(w / box.width, h / box.height);
  return { scale, x: (stage.width - box.width * scale) / 2, y: (stage.height - box.height * scale) / 2 };
}

/** From half the "fit" zoom out to 10× in: enough to place feet on a tiny crimp. */
export function scaleLimits(stage: Size, box: Size): ScaleLimits {
  const fit = fitViewport(stage, box).scale;
  return { min: fit * 0.5, max: fit * 10 };
}

export function clampScale(scale: number, limits: ScaleLimits): number {
  return Math.min(limits.max, Math.max(limits.min, scale));
}

/** Zooms by `factor` keeping the world point under `anchor` (screen px) fixed. */
export function zoomAt(v: Viewport, anchor: Point, factor: number, limits: ScaleLimits): Viewport {
  const scale = clampScale(v.scale * factor, limits);
  const world = screenToWorld(anchor, v);
  return { scale, x: anchor.x - world.x * scale, y: anchor.y - world.y * scale };
}
