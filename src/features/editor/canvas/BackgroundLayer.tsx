import type Konva from 'konva';
import { useEffect, useMemo, useRef } from 'react';
import { Group, Image as KonvaImage, Layer, Rect, Shape } from 'react-konva';
import Filters from './filters';
import { boxSize, photoRect } from '../../../model/geometry';
import type { Background, BlueprintStyle, PhotoSource } from '../../../model/types';
import { routeSides, hashSeed } from './routeSides';
import { useImageElement } from './useImageElement';

/** The blueprint is a sheet of graph paper: cream with faint blue ruling and an ink frame. */
export const BLUEPRINT_COLORS = {
  paper: '#fdfaf2',
  minor: '#dbe3ee',
  major: '#a9bcd6',
  frame: '#1f2a3c',
  /** The sides of the route: rock outline and the hatching of the rock beyond it. */
  rock: '#2b2620',
  hatch: '#b8ae9c',
} as const;

/**
 * Static background: never listens to events, so it costs nothing on hit tests.
 * `onReady` fires once everything is drawn (photo decoded and filtered): snapshots wait for it.
 */
export function BackgroundLayer({
  background,
  seed,
  onReady,
}: {
  background: Background;
  /** Shapes the sides of the route (the project id): each route keeps its own profile. */
  seed: string;
  onReady?: () => void;
}) {
  const box = boxSize(background.aspectRatio);
  const showPhoto = background.mode === 'photo' && background.photo;
  useEffect(() => {
    if (!showPhoto) onReady?.();
  }, [showPhoto, onReady]);
  return (
    <Layer listening={false}>
      <Rect width={box.width} height={box.height} fill={showPhoto ? '#000' : BLUEPRINT_COLORS.paper} />
      {showPhoto ? (
        <Photo background={background} photo={background.photo!} onReady={onReady} />
      ) : (
        <>
          <Blueprint width={box.width} height={box.height} style={background.blueprint} />
          {background.blueprint.sides && (
            <Sides width={box.width} height={box.height} cell={box.width * background.blueprint.cellSize} seed={seed} />
          )}
        </>
      )}
      <Rect
        width={box.width}
        height={box.height}
        stroke={showPhoto ? '#1f2a3c' : BLUEPRINT_COLORS.frame}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
      />
    </Layer>
  );
}

function Blueprint({ width, height, style }: { width: number; height: number; style: BlueprintStyle }) {
  const cell = width * style.cellSize;
  if (style.pattern === 'blank' || cell <= 0) return null;

  if (style.pattern === 'dots') {
    const r = cell * 0.07;
    return (
      <Shape
        fill={BLUEPRINT_COLORS.major}
        sceneFunc={(ctx, shape) => {
          ctx.beginPath();
          for (let x = cell; x < width; x += cell) {
            for (let y = cell; y < height; y += cell) {
              ctx.moveTo(x + r, y);
              ctx.arc(x, y, r, 0, Math.PI * 2);
            }
          }
          ctx.fillShape(shape);
        }}
      />
    );
  }

  // Grid: thin lines every cell, stronger every 5 cells. Constant on-screen width.
  const lines = (major: boolean) => (ctx: Konva.Context, shape: Konva.Shape) => {
    ctx.beginPath();
    let i = 1;
    for (let x = cell; x < width - 0.01; x += cell, i++) {
      if ((i % 5 === 0) !== major) continue;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    i = 1;
    for (let y = cell; y < height - 0.01; y += cell, i++) {
      if ((i % 5 === 0) !== major) continue;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.strokeShape(shape);
  };
  return (
    <>
      <Shape stroke={BLUEPRINT_COLORS.minor} strokeWidth={1} strokeScaleEnabled={false} sceneFunc={lines(false)} />
      <Shape stroke={BLUEPRINT_COLORS.major} strokeWidth={1.5} strokeScaleEnabled={false} sceneFunc={lines(true)} />
    </>
  );
}

/**
 * The sides of the route (`routeSides`): the rock beyond each edge is paper with a diagonal
 * hatching, the edges and the cracks are drawn in ink, the ground is a hatched band at the foot.
 */
function Sides({ width, height, cell, seed }: { width: number; height: number; cell: number; seed: string }) {
  const sides = useMemo(() => routeSides({ width, height }, cell, hashSeed(seed)), [width, height, cell, seed]);
  if (cell <= 0) return null;
  const { left, right, cracks, ground } = sides;

  // Outer rock areas: left band, right band, ground band.
  const outline = (ctx: Konva.Context) => {
    ctx.beginPath();
    ctx.moveTo(0, ground);
    for (const p of left) ctx.lineTo(p.x, p.y);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.moveTo(width, ground);
    for (const p of right) ctx.lineTo(p.x, p.y);
    ctx.lineTo(width, 0);
    ctx.closePath();
    ctx.rect(0, ground, width, height - ground);
  };
  const gap = cell * 0.3;

  return (
    <>
      <Shape
        fill={BLUEPRINT_COLORS.paper}
        sceneFunc={(ctx, shape) => {
          outline(ctx);
          ctx.fillShape(shape);
        }}
      />
      <Group clipFunc={(ctx) => outline(ctx as unknown as Konva.Context)}>
        <Shape
          stroke={BLUEPRINT_COLORS.hatch}
          strokeWidth={1}
          strokeScaleEnabled={false}
          sceneFunc={(ctx, shape) => {
            ctx.beginPath();
            // 45° lines across the whole box; the clip keeps only the rock.
            for (let c = -height; c < width; c += gap) {
              ctx.moveTo(c, height);
              ctx.lineTo(c + height, 0);
            }
            ctx.strokeShape(shape);
          }}
        />
      </Group>
      <Shape
        stroke={BLUEPRINT_COLORS.rock}
        strokeWidth={2}
        strokeScaleEnabled={false}
        lineJoin="round"
        lineCap="round"
        sceneFunc={(ctx, shape) => {
          ctx.beginPath();
          for (const line of [left, right]) {
            line.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          }
          ctx.moveTo(0, ground);
          ctx.lineTo(width, ground);
          ctx.strokeShape(shape);
        }}
      />
      <Shape
        stroke={BLUEPRINT_COLORS.rock}
        strokeWidth={1.25}
        strokeScaleEnabled={false}
        lineJoin="round"
        lineCap="round"
        sceneFunc={(ctx, shape) => {
          ctx.beginPath();
          for (const line of cracks) {
            line.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          }
          ctx.strokeShape(shape);
        }}
      />
    </>
  );
}

function Photo({ background, photo, onReady }: { background: Background; photo: PhotoSource; onReady?: () => void }) {
  const img = useImageElement(photo.imageId);
  const ref = useRef<Konva.Image>(null);
  const rect = photoRect(background)!;
  const { grayscale, contrast, brightness } = photo.adjust;

  // Filters need a cached bitmap. Cache at the photo's own resolution (pixelRatio 1):
  // the device pixel ratio would multiply the memory by up to 9 on a phone.
  useEffect(() => {
    const node = ref.current;
    if (!node || !img) return;
    const filters = [];
    if (grayscale) filters.push(Filters.Grayscale);
    if (contrast !== 0) filters.push(Filters.Contrast);
    if (brightness !== 0) filters.push(Filters.Brighten);
    node.clearCache();
    node.filters(filters);
    node.contrast(contrast);
    node.brightness(brightness);
    if (filters.length) node.cache({ pixelRatio: 1 });
    node.getLayer()?.batchDraw();
    onReady?.();
  }, [img, grayscale, contrast, brightness, onReady]);

  if (!img) return null;
  return (
    <Group x={rect.x} y={rect.y} scaleX={rect.width / photo.width} scaleY={rect.height / photo.height}>
      <KonvaImage ref={ref} image={img} width={photo.width} height={photo.height} />
    </Group>
  );
}
