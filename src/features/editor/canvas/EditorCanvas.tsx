// SPDX-License-Identifier: AGPL-3.0-only
import type Konva from 'konva';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { Stage } from 'react-konva';
import { uiState } from '../../../db/uiState';
import {
  activeBeta,
  addMarker,
  addNode,
  isEditable,
  layerOfMarker,
  settleMarker,
  settleNode,
  updateMarker,
  updateNode,
} from '../../../model/edit';
import {
  canExtend,
  canShrink,
  extendSheet,
  extensionSize,
  shrinkSheet,
  stripOccupied,
  viewportAfterExtend,
  viewportAfterShrink,
  type Side,
} from '../../../model/extend';
import {
  boxSize,
  fitViewport,
  followRect,
  insideBox,
  scaleLimits,
  screenToWorld,
  toNormalized,
  toWorld,
  zoomAt,
  type Point,
  type Size,
  type Viewport,
} from '../../../model/geometry';
import { newId } from '../../../model/id';
import { playbackFrame, playbackSteps, stepBounds, stepIndexOf } from '../../../model/playback';
import { onLine, sectionAt } from '../../../model/section';
import type { NPoint, Project } from '../../../model/types';
import { beginBatch, cancelBatch, endBatch, useDocument } from '../../../store/documentStore';
import { usePrefs } from '../../../store/prefs';
import { useUi } from '../../../store/uiStore';
import { DEFAULT_TAP_SLOP, idle, step, type GestureEvent, type GestureState } from '../gestures/gestureMachine';
import { BackgroundLayer } from './BackgroundLayer';
import { hitTest, itemBoost, selectedHit } from './items';
import { ItemsLayers } from './ItemsLayers';
import { HeightGuide, RouteLine, type RouteLineHandle } from './RouteLine';
import { canvasPalette, rockOf } from './palette';
import { edgesAt, PULL_TO_ADD } from './sheetEdges';
import { SheetEdgesLayer, type SheetEdgesHandle } from './SheetEdgesLayer';

const SIDES: readonly Side[] = ['top', 'bottom', 'left', 'right'];
const extendableSides = (p: Project) => SIDES.filter((side) => canExtend(p, side));
/** Sides that can give back a strip (empty or not: a full strip shows why it stays). */
const shrinkableSides = (p: Project) => SIDES.filter((side) => canShrink(p, side));

/** Playback keeps the current step this far (px) from the screen edges. */
const FOLLOW_MARGIN = 40;
const FOLLOW_MS = 350;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** Playback, the attempt log and a beta opened from a link show the wall without editing it. */
const readOnly = () => {
  const ui = useUi.getState();
  return ui.playback !== null || ui.diary !== null || ui.viewing;
};
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * The canvas: a projection of the document. Gestures go through the pure gesture
 * machine; while they run the stage transform is written directly (no React
 * render), and the result is committed to the UI store once at the end.
 */
export function EditorCanvas({ project }: { project: Project }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [size, setSize] = useState<Size | null>(null);
  const viewport = useUi((s) => s.viewport);
  const setViewport = useUi((s) => s.setViewport);
  const fitRequest = useUi((s) => s.fitRequest);
  const selection = useUi((s) => s.selection);
  const playback = useUi((s) => s.playback);
  const beta = activeBeta(project);
  const background = project.background;
  const box = useMemo(() => boxSize(background.aspectRatio), [background.aspectRatio]);
  // The theme and arrows are device settings (the theme can follow the phone); the side colours can be the route's own.
  const limbColors = project.limbColors;
  const rock = rockOf(background);
  const prefs = usePrefs();
  const pal = useMemo(() => canvasPalette(prefs.theme, prefs, limbColors, rock), [prefs, limbColors, rock]);
  const diary = useUi((s) => s.diary);
  const fullscreen = useUi((s) => s.fullscreen);
  // The eye on the wall hides the drawing while editing; playback and the log always show it.
  const drawingsHidden = useUi((s) => s.drawingsHidden) && !playback && !diary;
  const viewing = useUi((s) => s.viewing);
  const locked = !!playback || !!diary || viewing;
  const sides = locked ? [] : extendableSides(project);
  const shrinkSides = locked ? [] : shrinkableSides(project);
  const grips = SIDES.filter((side) => sides.includes(side) || shrinkSides.includes(side));
  const steps = useMemo(() => playbackSteps(beta), [beta]);
  const playIndex = playback?.index ?? null;
  const frame = useMemo(
    () => (playIndex === null ? null : playbackFrame(beta, steps, playIndex)),
    [beta, steps, playIndex],
  );
  const edgesRef = useRef<SheetEdgesHandle>(null);
  const lineRef = useRef<RouteLineHandle>(null);
  const sectionIndex = useUi((s) => s.section);
  const section = useMemo(() => (sectionIndex === null ? null : sectionAt(beta, sectionIndex)), [beta, sectionIndex]);
  const pointed = selection?.type === 'marker' ? beta.markers.find((m) => m.id === selection.id && onLine(m)) : undefined;

  useLayoutEffect(() => {
    const el = containerRef.current!;
    let at: { top: number; left: number } | null = null;
    const measure = () => {
      const r = el.getBoundingClientRect();
      // The header or the route line hides or comes back: move the view so the wall stays still on screen.
      const v = useUi.getState().viewport;
      if (at && v && (r.top !== at.top || r.left !== at.left)) useUi.getState().setViewport({ ...v, x: v.x + at.left - r.left, y: v.y + at.top - r.top });
      at = { top: r.top, left: r.left };
      setSize((s) => (s && s.width === r.width && s.height === r.height ? s : { width: r.width, height: r.height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Initial view: the last one used on this project, or "fit".
  const initialised = useRef(false);
  useEffect(() => {
    if (!size || initialised.current) return;
    initialised.current = true;
    let cancelled = false;
    void uiState.getViewport(project.id).then((saved) => {
      if (!cancelled) setViewport(saved ?? fitViewport(size, box));
    });
    return () => {
      cancelled = true;
      initialised.current = false;
    };
    // Only on first measure; later changes are handled below.
  }, [size !== null, project.id]);

  // Refit when the box shape changes (a photo with another ratio) or on request.
  const lastRatio = useRef(background.aspectRatio);
  const lastFit = useRef(fitRequest);
  useEffect(() => {
    if (!size) return;
    if (lastRatio.current !== background.aspectRatio || lastFit.current !== fitRequest) {
      lastRatio.current = background.aspectRatio;
      lastFit.current = fitRequest;
      setViewport(fitViewport(size, box));
    }
  }, [background.aspectRatio, fitRequest, size, box, setViewport]);

  // Persist the committed view (debounced), so reopening the project lands in the same place.
  useEffect(() => {
    // With the eye off the wall is wider (no route line): that view is not the one to come back to.
    // Nor is the view of a beta opened from a link: it is not a project of this device.
    if (!viewport || drawingsHidden || viewing) return;
    const t = setTimeout(() => void uiState.setViewport(project.id, viewport), 300);
    return () => clearTimeout(t);
  }, [viewport, drawingsHidden, viewing, project.id]);

  const limits = useMemo(() => (size ? scaleLimits(size, box) : { min: 0.01, max: 100 }), [size, box]);

  // Playback: bring the current step into view with a short glide (a jump with reduced motion).
  const followAnim = useRef<number | null>(null);
  /** Where the glide is now, so a finger can take over from that exact spot. */
  const followAt = useRef<Viewport | null>(null);
  const stopFollow = () => {
    if (followAnim.current !== null) cancelAnimationFrame(followAnim.current);
    followAnim.current = null;
  };
  const glideTo = (b: { min: NPoint; max: NPoint }) => {
    // Steps can change faster than the glide: carry on from where it is now.
    const from = (followAnim.current !== null && followAt.current) || useUi.getState().viewport;
    if (!size || !from) return;
    const a = toWorld(b.min, background.aspectRatio);
    const c = toWorld(b.max, background.aspectRatio);
    const to = followRect(from, size, box, { x: a.x, y: a.y, width: c.x - a.x, height: c.y - a.y }, FOLLOW_MARGIN, limits.min);
    const gliding = followAnim.current !== null;
    stopFollow();
    if (to === from) {
      if (gliding) setViewport(from);
      return;
    }
    if (reducedMotion()) return setViewport(to);
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / FOLLOW_MS);
      const e = easeInOut(t);
      const v = {
        x: from.x + (to.x - from.x) * e,
        y: from.y + (to.y - from.y) * e,
        scale: from.scale + (to.scale - from.scale) * e,
      };
      if (t < 1) {
        followAt.current = v;
        applyTransform(v);
        followAnim.current = requestAnimationFrame(tick);
      } else {
        followAnim.current = null;
        setViewport(to);
      }
    };
    followAnim.current = requestAnimationFrame(tick);
  };
  useEffect(() => {
    const step = playIndex === null ? undefined : steps[playIndex];
    if (!step) return;
    const b = stepBounds(step);
    const v = useUi.getState().viewport;
    if (step.kind === 'tactic' && onLine(step.marker) && size && v) {
      // Only its height matters: the wall does not move sideways for a marker of the route line.
      const x = Math.min(1, Math.max(0, screenToWorld({ x: size.width / 2, y: 0 }, v).x / box.width));
      b.min.x = b.max.x = x;
    }
    glideTo(b);
    // Only when the step changes: panning away between steps is the user's choice.
  }, [playIndex, steps]);
  useEffect(() => stopFollow, []);
  /** Brings the section on show into view: not while the finger slides, the line would run away from it. */
  const showSection = () => {
    const index = useUi.getState().section;
    const s = index === null ? null : sectionAt(beta, index);
    if (!s) return;
    const xs = beta.nodes.filter((n) => s.ids.has(n.id)).map((n) => n.pos.x);
    glideTo({ min: { x: Math.min(...xs), y: s.top }, max: { x: Math.max(...xs), y: s.bottom } });
  };
  const sectionRequest = useUi((s) => s.sectionRequest);
  useEffect(() => {
    if (sectionRequest) showSection();
  }, [sectionRequest]);

  // Entering playback shows the whole wall (the canvas also gets shorter), until a finger
  // moves the view; leaving it gives back the view used for editing.
  const playing = playback !== null;
  const viewTouched = useRef(false);
  const editingView = useRef<Viewport | null>(null);
  useEffect(() => {
    viewTouched.current = false;
    if (playing) {
      editingView.current = useUi.getState().viewport;
    } else if (editingView.current) {
      stopFollow();
      setViewport(editingView.current);
      editingView.current = null;
    }
  }, [playing]);
  useEffect(() => {
    if (!playing || !size || viewTouched.current) return;
    stopFollow();
    setViewport(fitViewport(size, box));
  }, [playing, size, box]);

  const gesture = useRef<GestureState>(idle);
  /** Item being dragged and where it started (to put it back on cancel). */
  const dragging = useRef<{ type: 'node' | 'marker'; id: string; from: NPoint } | null>(null);
  const applyTransform = (v: Viewport) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.position({ x: v.x, y: v.y });
    stage.scale({ x: v.scale, y: v.scale });
    stage.batchDraw();
    lineRef.current?.follow(v);
  };

  const feed = useCallback(
    (e: GestureEvent) => {
      const current = useUi.getState().viewport;
      if (!current) return;
      const r = step(gesture.current, e, current, { tapSlop: DEFAULT_TAP_SLOP, limits });
      gesture.current = r.state;
      for (const fx of r.effects) {
        switch (fx.type) {
          case 'transform':
            applyTransform(fx.viewport);
            break;
          case 'commit':
            setViewport(fx.viewport);
            break;
          case 'tap':
            onTap(screenToWorld(fx.p, current), current.scale);
            break;
          case 'drag':
            onDrag(fx.target, fx.dx / current.scale, fx.dy / current.scale);
            break;
          case 'dragEnd':
          case 'dragCancel':
            endDrag(fx.type === 'dragCancel');
            break;
          case 'stretch':
            showStretch(fx.side, fx.pull, current, !!fx.inward);
            break;
          case 'stretchEnd':
          case 'stretchCancel':
            edgesRef.current?.hide();
            if (fx.type === 'stretchEnd' && fx.pull >= PULL_TO_ADD) {
              if (fx.inward) removeStrip(fx.side, current);
              else addSheet(fx.side, current);
            }
            break;
        }
      }
    },
    [limits, setViewport],
  );

  /**
   * The item under the finger, if it may be dragged: it then drags instead of panning.
   * Only the selected item can be dragged; tap a hold first to select it.
   */
  const dragTargetAt = (p: Point): string | undefined => {
    const ui = useUi.getState();
    const v = ui.viewport;
    const doc = useDocument.getState().project;
    if (!v || !doc || readOnly()) return undefined;
    const b = activeBeta(doc);
    const hit = selectedHit(b, doc.background.aspectRatio, screenToWorld(p, v), v.scale, ui.selection, itemBoost(doc.background.mode));
    return hit && isEditable(b, hit.layer) ? hit.id : undefined;
  };

  /**
   * Sheet edges under the finger: pulling one that can grow outwards adds a sheet, pushing one
   * that can shrink inwards takes a strip away.
   */
  const edgesUnder = (p: Point): { edges?: Side[]; shrinkEdges?: Side[] } => {
    const v = useUi.getState().viewport;
    const doc = useDocument.getState().project;
    if (!v || !doc || readOnly()) return {};
    const grow = extendableSides(doc);
    const shrink = shrinkableSides(doc);
    const found = edgesAt(p, v, boxSize(doc.background.aspectRatio), SIDES.filter((s) => grow.includes(s) || shrink.includes(s)));
    const edges = found.filter((s) => grow.includes(s));
    const shrinkEdges = found.filter((s) => shrink.includes(s));
    return { edges: edges.length ? edges : undefined, shrinkEdges: shrinkEdges.length ? shrinkEdges : undefined };
  };

  const showStretch = (side: Side, pull: number, v: Viewport, inward: boolean) => {
    const doc = useDocument.getState().project;
    const el = containerRef.current;
    if (!doc || !el) return;
    const r = el.getBoundingClientRect();
    const a = screenToWorld({ x: 0, y: 0 }, v);
    const b = screenToWorld({ x: r.width, y: r.height }, v);
    edgesRef.current?.show({
      side,
      pull,
      strip: extensionSize(doc, side),
      inward,
      blocked: inward && stripOccupied(doc, side),
      visible: { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y },
    });
  };

  /** Adds a sheet on `side`, keeping everything already drawn still on screen. One undo step. */
  const addSheet = (side: Side, v: Viewport) => {
    const doc = useDocument.getState().project;
    if (!doc || !canExtend(doc, side)) return;
    const next = extendSheet(doc, side);
    // Not a new box shape to fit: the view is moved on purpose below.
    lastRatio.current = next.background.aspectRatio;
    useDocument.getState().edit((p) => (p === doc ? next : extendSheet(p, side)));
    setViewport(viewportAfterExtend(v, doc, side));
  };

  /** Takes a strip away from `side` if nothing is drawn on it, keeping the rest still on screen. One undo step. */
  const removeStrip = (side: Side, v: Viewport) => {
    const doc = useDocument.getState().project;
    if (!doc || !canShrink(doc, side) || stripOccupied(doc, side)) return;
    const next = shrinkSheet(doc, side);
    lastRatio.current = next.background.aspectRatio;
    useDocument.getState().edit((p) => (p === doc ? next : shrinkSheet(p, side)));
    setViewport(viewportAfterShrink(v, doc, side));
  };

  /** Tap: select what is under the finger, else place with the armed tool, else deselect. */
  const onTap = (world: Point, scale: number) => {
    const doc = useDocument.getState().project;
    if (!doc) return;
    const ui = useUi.getState();
    const b = activeBeta(doc);
    const ratio = doc.background.aspectRatio;
    const hit = hitTest(b, ratio, world, scale, itemBoost(doc.background.mode));
    if (ui.diary) {
      // Attempt log: only the hold of a fall can be picked, nothing is edited.
      if (ui.diary.step === 'pick' && hit?.type === 'node') ui.setDiary({ step: 'details', nodeId: hit.id });
      return;
    }
    // Full screen is for looking: a tap anywhere only brings the bars back.
    if (ui.fullscreen) return ui.setFullscreen(false);
    if (ui.drawingsHidden && !ui.playback) return; // nothing to tap on: the drawing is hidden
    if (ui.playback) {
      // Playback edits nothing: a tap on a played item jumps to its step and pauses there.
      const index = hit ? stepIndexOf(playbackSteps(b), hit.id) : -1;
      if (index >= 0) ui.setPlayback({ index, playing: false });
      return;
    }
    if (hit) return ui.select({ type: hit.type, id: hit.id });
    if (ui.section !== null) return ui.setSection(null); // back to the whole route
    const tool = ui.tool;
    const layer = tool && (tool.type === 'node' ? 'movement' : layerOfMarker(tool.kind));
    if (!tool || !layer || !insideBox(world, ratio) || !isEditable(b, layer)) return ui.select(null);
    const id = newId();
    const pos = toNormalized(world, ratio);
    const { edit } = useDocument.getState();
    if (tool.type === 'node') {
      edit((p) => addNode(p, tool.limb, pos, id));
      ui.select({ type: 'node', id });
    } else {
      edit((p) => addMarker(p, tool.kind, pos, id));
      ui.select({ type: 'marker', id });
    }
  };

  /** Relative drag: the item moves by the finger's offset, it does not jump under it. */
  const onDrag = (id: string, dxWorld: number, dyWorld: number) => {
    const doc = useDocument.getState().project;
    if (!doc) return;
    const b = activeBeta(doc);
    const ratio = doc.background.aspectRatio;
    if (!dragging.current || dragging.current.id !== id) {
      const node = b.nodes.find((n) => n.id === id);
      const marker = node ? undefined : b.markers.find((m) => m.id === id);
      const item = node ?? marker;
      if (!item) return;
      dragging.current = { type: node ? 'node' : 'marker', id, from: item.pos };
      beginBatch();
      // Grabbing an item also selects it, so its details show while it moves.
      useUi.getState().select({ type: dragging.current.type, id });
    }
    const start = toWorld(dragging.current.from, ratio);
    setItemPos(toNormalized({ x: start.x + dxWorld, y: start.y + dyWorld }, ratio));
  };

  const setItemPos = (pos: NPoint) => {
    const d = dragging.current;
    if (!d) return;
    useDocument.getState().edit((p) => (d.type === 'node' ? updateNode(p, d.id, { pos }) : updateMarker(p, d.id, { pos })));
  };

  const endDrag = (cancel: boolean) => {
    const d = dragging.current;
    if (!d) return;
    dragging.current = null;
    if (cancel) return cancelBatch();
    // Dropped in another part of the route, it takes the move of that height (same undo step).
    useDocument.getState().edit((p) => (d.type === 'node' ? settleNode(p, d.id, d.from) : settleMarker(p, d.id, d.from)));
    endBatch();
  };

  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = containerRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    viewTouched.current = true;
    // A finger on the wall takes over from the playback glide.
    if (followAnim.current !== null) {
      stopFollow();
      if (followAt.current) setViewport(followAt.current);
    }
    const p = local(e);
    const target = dragTargetAt(p);
    feed({ type: 'down', id: e.pointerId, p, target, ...(target ? {} : edgesUnder(p)) });
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => feed({ type: 'move', id: e.pointerId, p: local(e) });
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => feed({ type: 'up', id: e.pointerId, p: local(e) });
  const onPointerCancel = (e: PointerEvent<HTMLDivElement>) => feed({ type: 'cancel', id: e.pointerId });

  // Desktop: wheel / trackpad pinch zooms around the cursor.
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    const current = useUi.getState().viewport;
    if (!current || gesture.current.kind !== 'idle' || followAnim.current !== null) return;
    viewTouched.current = true;
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    setViewport(zoomAt(current, local(e), factor, limits));
  };

  const line = size && viewport && !drawingsHidden && (
    <RouteLine
      ref={lineRef}
      project={project}
      viewport={viewport}
      height={size.height}
      pal={pal}
      frame={frame}
      section={section}
      onSettle={showSection}
    />
  );

  return (
    <>
      <div
        ref={containerRef}
        data-testid="canvas"
        data-mode={background.mode}
        data-pattern={background.blueprint.pattern}
        data-sides={background.blueprint.sides}
        data-rock={background.blueprint.rock ?? 'none'}
        data-ratio={background.aspectRatio.toFixed(4)}
        data-scale={viewport?.scale.toFixed(4)}
        data-vx={viewport?.x.toFixed(1)}
        data-vy={viewport?.y.toFixed(1)}
        data-nodes={beta.nodes.length}
        data-markers={beta.markers.length}
        data-extendable={sides.join(' ')}
        data-shrinkable={shrinkSides.join(' ')}
        data-playback={playIndex ?? undefined}
        data-section={section ? `${section.from}-${section.to}` : undefined}
        data-diary={diary?.step}
        data-drawings={drawingsHidden ? 'hidden' : 'shown'}
        data-fullscreen={fullscreen || undefined}
        className="relative h-full w-full touch-none overflow-hidden select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      >
        {size && viewport && (
          <Stage
            ref={stageRef}
            width={size.width}
            height={size.height}
            x={viewport.x}
            y={viewport.y}
            scaleX={viewport.scale}
            scaleY={viewport.scale}
            listening={false}
          >
            <BackgroundLayer background={background} seed={project.id} pal={pal} />
            {!drawingsHidden && (
              <ItemsLayers
                beta={beta}
                aspectRatio={background.aspectRatio}
                scale={viewport.scale}
                selection={selection}
                frame={frame}
                lit={section?.ids}
                pal={pal}
                boost={itemBoost(background.mode)}
              />
            )}
            {pointed && !drawingsHidden && <HeightGuide beta={beta} marker={pointed} aspectRatio={background.aspectRatio} scale={viewport.scale} pal={pal} />}
            <SheetEdgesLayer ref={edgesRef} box={box} scale={viewport.scale} sides={grips} />
          </Stage>
        )}
      </div>
      {line}
    </>
  );
}
