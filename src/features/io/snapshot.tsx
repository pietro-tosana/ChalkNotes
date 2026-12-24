// SPDX-License-Identifier: AGPL-3.0-only
import type Konva from 'konva';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Layer, Rect, Stage, Text } from 'react-konva';
import { t } from '../../i18n';
import { activeBeta, getLayer } from '../../model/edit';
import { boxSize, WORLD_WIDTH } from '../../model/geometry';
import { onLine } from '../../model/section';
import type { Project } from '../../model/types';
import { BackgroundLayer } from '../editor/canvas/BackgroundLayer';
import { itemBoost } from '../editor/canvas/items';
import { ItemsLayers } from '../editor/canvas/ItemsLayers';
import { LineDrawing } from '../editor/canvas/LineDrawing';
import { LINE, lineLayout } from '../editor/canvas/lineLayout';
import { canvasPalette, rockOf } from '../editor/canvas/palette';
import type { Theme } from '../../store/prefs';

/**
 * Off-screen picture of the whole wall (not the zoomed view), with only the visible
 * layers. Rendered by the same Konva components as the editor, in a detached React
 * root, then encoded once the background is ready.
 */

export interface SnapshotOptions {
  /**
   * Layout width in CSS px: node and marker sizes are relative to it, as on a screen
   * of that width. 600 shows them at full size.
   */
  layoutWidth: number;
  /** Output width in pixels (before the pixel budget). */
  outputWidth: number;
  /** The route line left of the wall, if it has any marker. Without it, only holds and clips. */
  line?: boolean;
  /** Strip under the wall with name, grade and crag. */
  caption?: boolean;
  mime?: 'image/png' | 'image/jpeg';
  quality?: number;
  /** Sheet colours; by default the app's theme. The shared image is always 'light'. */
  theme?: Theme;
}

/** iOS caps a canvas at ~16.7 Mpx: stay well under it. */
export const MAX_PIXELS = 12_000_000;
export const CAPTION_HEIGHT = 76;
const READY_TIMEOUT_MS = 8000;

export interface SnapshotLayout {
  /** Stage size in CSS px. */
  width: number;
  /** Width of the route line's column, 0 without it. */
  lineWidth: number;
  height: number;
  wallHeight: number;
  /** World → CSS px. */
  scale: number;
  /** CSS px → output pixels. */
  pixelRatio: number;
}

export function snapshotLayout(aspectRatio: number, o: Pick<SnapshotOptions, 'layoutWidth' | 'outputWidth' | 'caption'>, line = false): SnapshotLayout {
  const lineWidth = line ? LINE.width : 0;
  const width = o.layoutWidth + lineWidth;
  const scale = o.layoutWidth / WORLD_WIDTH;
  const wallHeight = boxSize(aspectRatio).height * scale;
  const height = wallHeight + (o.caption ? CAPTION_HEIGHT : 0);
  const wanted = o.outputWidth / width;
  const budget = Math.sqrt(MAX_PIXELS / (width * height));
  return { width, lineWidth, height, wallHeight, scale, pixelRatio: Math.min(wanted, budget) };
}

export function renderSnapshot(project: Project, options: SnapshotOptions): Promise<Blob> {
  const container = document.createElement('div');
  const root = createRoot(container);
  return new Promise<Blob>((resolve, reject) => {
    const done = (stage: Konva.Stage, layout: SnapshotLayout) => {
      stage.toBlob({
        pixelRatio: layout.pixelRatio,
        mimeType: options.mime ?? 'image/png',
        quality: options.quality,
        callback: (blob) => (blob ? resolve(blob) : reject(new Error('Snapshot encoding failed'))),
      });
    };
    root.render(<SnapshotStage project={project} options={options} onReady={done} />);
  }).finally(() => root.unmount());
}

/** Something to show on the route line: a visible marker that is not a clip. */
function hasLine(project: Project): boolean {
  const beta = activeBeta(project);
  return beta.markers.some((m) => onLine(m) && getLayer(beta, m.layer).visible);
}

function SnapshotStage({
  project,
  options,
  onReady,
}: {
  project: Project;
  options: SnapshotOptions;
  onReady: (stage: Konva.Stage, layout: SnapshotLayout) => void;
}) {
  const stageRef = useRef<Konva.Stage>(null);
  const fired = useRef(false);
  const layout = useMemo(() => snapshotLayout(project.background.aspectRatio, options, !!options.line && hasLine(project)), [project, options]);
  const rock = rockOf(project.background);
  const pal = useMemo(() => canvasPalette(options.theme, undefined, project.limbColors, rock), [options.theme, project.limbColors, rock]);

  const fire = useCallback(() => {
    if (fired.current) return;
    fired.current = true;
    // Let Konva draw the last batch before encoding.
    requestAnimationFrame(() => stageRef.current && onReady(stageRef.current, layout));
  }, [onReady, layout]);

  // A photo that cannot be loaded must not hang the export: draw what is there.
  useEffect(() => {
    const timer = setTimeout(fire, READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [fire]);

  const beta = activeBeta(project);
  const k = 1 / layout.scale;
  return (
    <Stage ref={stageRef} width={layout.width} height={layout.height} x={layout.lineWidth} scaleX={layout.scale} scaleY={layout.scale} listening={false}>
      <BackgroundLayer background={project.background} seed={project.id} pal={pal} onReady={fire} />
      <ItemsLayers
        beta={beta}
        aspectRatio={project.background.aspectRatio}
        scale={layout.scale}
        selection={null}
        pal={pal}
        boost={itemBoost(project.background.mode)}
      />
      {layout.lineWidth > 0 && (
        <Layer x={-layout.lineWidth * k} scaleX={k} scaleY={k}>
          <Rect width={layout.lineWidth} height={layout.wallHeight} fill={pal.panel} />
          <Rect x={layout.lineWidth - 1} width={1} height={layout.wallHeight} fill={pal.major} />
          <LineDrawing layout={lineLayout(beta, 0, layout.wallHeight, layout.wallHeight)} pal={pal} />
        </Layer>
      )}
      {options.caption && (
        <Layer x={-layout.lineWidth * k} y={layout.wallHeight * k} scaleX={k} scaleY={k}>
          <Caption project={project} width={layout.width} />
        </Layer>
      )}
    </Stage>
  );
}

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

function Caption({ project, width }: { project: Project; width: number }) {
  const { meta } = project;
  const title = [meta.name, meta.grade].filter(Boolean).join('  ');
  const sub = [t.style[meta.style], meta.area, meta.crag, meta.sector].filter(Boolean).join(' · ');
  const pad = 16;
  return (
    <>
      <Rect width={width} height={CAPTION_HEIGHT} fill="#f6f1e7" />
      <Rect y={CAPTION_HEIGHT - 1} width={width} height={1} fill="#e4dccb" />
      <Text
        x={pad}
        y={14}
        width={width - pad * 2 - 110}
        text={title}
        fontSize={24}
        fontStyle="bold"
        fontFamily={FONT}
        fill="#1f2a3c"
        wrap="none"
        ellipsis
      />
      <Text x={pad} y={46} width={width - pad * 2} text={sub} fontSize={16} fontFamily={FONT} fill="#55534c" wrap="none" ellipsis />
      <Text
        x={width - pad - 110}
        y={18}
        width={110}
        align="right"
        text={t.appName}
        fontSize={15}
        fontStyle="bold"
        fontFamily={FONT}
        fill="#2f5d46"
      />
    </>
  );
}
