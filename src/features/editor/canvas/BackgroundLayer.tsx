import type Konva from 'konva';
import { useEffect, useRef } from 'react';
import { Group, Image as KonvaImage, Layer, Rect, Shape } from 'react-konva';
import Filters from './filters';
import { boxSize, photoRect } from '../../../model/geometry';
import type { Background, BlueprintStyle, PhotoSource } from '../../../model/types';
import { useImageElement } from './useImageElement';

/** The blueprint is a sheet of graph paper: cream with faint blue ruling and an ink frame. */
export const BLUEPRINT_COLORS = {
  paper: '#fdfaf2',
  minor: '#dbe3ee',
  major: '#a9bcd6',
  frame: '#1f2a3c',
} as const;

/**
 * Static background: never listens to events, so it costs nothing on hit tests.
 * `onReady` fires once everything is drawn (photo decoded and filtered): snapshots wait for it.
 */
export function BackgroundLayer({ background, onReady }: { background: Background; onReady?: () => void }) {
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
        <Blueprint width={box.width} height={box.height} style={background.blueprint} />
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
