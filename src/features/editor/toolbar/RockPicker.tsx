// SPDX-License-Identifier: AGPL-3.0-only
import { useMemo } from 'react';
import { t } from '../../../i18n';
import { ROCK_KINDS, type RockKind } from '../../../model/types';
import { usePrefs } from '../../../store/prefs';
import { canvasPalette } from '../canvas/palette';
import { hashSeed } from '../canvas/routeSides';
import { rockTexture, traceBlob } from '../canvas/rockTexture';

type Choice = RockKind | 'none';
const CHOICES: readonly Choice[] = ['none', ...ROCK_KINDS];

/** The rock of the blueprint: one swatch per rock, drawn with the same texture as the wall. */
export function RockPicker({ value, onChange }: { value: RockKind | undefined; onChange: (rock: RockKind | undefined) => void }) {
  const current: Choice = value ?? 'none';
  return (
    <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t.bg.rock}>
      {CHOICES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === current}
          onClick={() => onChange(c === 'none' ? undefined : c)}
          className="flex min-h-11 min-w-11 flex-col items-center gap-1 rounded-xl p-0.5"
        >
          <span
            className={`block w-full overflow-hidden rounded-lg border ${
              c === current ? 'border-accent ring-2 ring-accent' : 'border-line'
            }`}
          >
            <Swatch rock={c === 'none' ? undefined : c} />
          </span>
          <span className={`text-center text-[12px] leading-tight ${c === current ? 'font-semibold text-fg' : 'text-muted'}`}>
            {t.bg.rocks[c]}
          </span>
        </button>
      ))}
    </div>
  );
}

const W = 96;
const H = 56;
const CELL = 8;

/** A small piece of sheet in the rock's tint, its texture a bit stronger than on the wall so it reads at this size. */
function Swatch({ rock }: { rock: RockKind | undefined }) {
  const { theme } = usePrefs();
  const pal = canvasPalette(theme, undefined, undefined, rock);
  const tex = useMemo(() => rockTexture({ width: W, height: H }, CELL, hashSeed(`swatch-${rock}`), rock), [rock]);
  const paths = useMemo(() => {
    const smooth = (shapes: { x: number; y: number }[][]) => {
      let d = '';
      const path = {
        moveTo: (x: number, y: number) => (d += `M${x.toFixed(1)} ${y.toFixed(1)}`),
        quadraticCurveTo: (cx: number, cy: number, x: number, y: number) =>
          (d += `Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`),
        closePath: () => (d += 'Z'),
      };
      for (const b of shapes) traceBlob(path, b);
      return d;
    };
    const polygons = (bands: { x: number; y: number }[][]) =>
      bands.map((band) => `M${band.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`).join('');
    return { blobs: smooth(tex.blobs), outlines: smooth(tex.outlines), streaks: polygons(tex.streaks), cores: polygons(tex.streakCores) };
  }, [tex]);
  const opacity = Math.min(1, pal.textureOpacity * 2.5);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-12 w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width={W} height={H} fill={pal.paper} />
      {paths.streaks && (
        <g fill={pal.streak} opacity={Math.min(1, pal.streakOpacity * 2)}>
          <path d={paths.streaks} opacity={0.55} />
          <path d={paths.cores} opacity={0.55} />
        </g>
      )}
      <g opacity={opacity} fill={pal.texture}>
        {paths.blobs && <path d={paths.blobs} opacity={0.45} />}
        {paths.outlines && <path d={paths.outlines} fill="none" stroke={pal.texture} strokeWidth={1} />}
        {tex.dots.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={d.r} />
        ))}
        {tex.lines.map((l, i) => (
          <polyline
            key={i}
            points={l.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            fill="none"
            stroke={pal.texture}
            strokeWidth={1}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </g>
    </svg>
  );
}
