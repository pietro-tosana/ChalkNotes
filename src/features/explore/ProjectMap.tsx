// SPDX-License-Identifier: MPL-2.0
import { useMemo } from 'react';
import { t } from '../../i18n';
import type { Project } from '../../model/types';
import { layoutPins, mapPins, type MapPin } from './mapLayout';

const W = 340;
const H = 220;

/**
 * A very simple, stylised map: paper, a few contour lines, one pin per crag with the number of
 * projects. No tiles and no network, so it works offline. [M6] friends' crags get hollow pins.
 */
export function ProjectMap({ list, onOpen }: { list: Project[]; onOpen: (pin: MapPin) => void }) {
  const { pins, unplaced } = useMemo(() => mapPins(list), [list]);
  const layout = useMemo(() => layoutPins(pins, W, H), [pins]);

  return (
    <div className="flex flex-col gap-2">
      <div className="card overflow-hidden p-0">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="group" aria-label={t.explore.mapTitle}>
          <rect width={W} height={H} className="fill-paper" />
          <Contours />
          {!pins.length && (
            <text x={W / 2} y={H / 2} textAnchor="middle" className="fill-muted text-[13px]">
              {t.explore.mapEmpty}
            </text>
          )}
          {layout.pins.map((pin) => {
            const right = pin.x > W - 110;
            const n = pin.projects.length;
            return (
              <g key={pin.key} transform={`translate(${pin.x.toFixed(1)} ${pin.y.toFixed(1)})`}>
                <path d="M0 0 C -4 -7 -11 -11 -11 -19 A 11 11 0 1 1 11 -19 C 11 -11 4 -7 0 0 Z" className="fill-rust stroke-panel" strokeWidth={2} />
                <text y={-15} textAnchor="middle" className="fill-on-accent text-[11px] font-bold">
                  {n}
                </text>
                <text
                  x={right ? -15 : 15}
                  y={-15}
                  textAnchor={right ? 'end' : 'start'}
                  className="fill-fg stroke-paper text-[13px] font-semibold"
                  strokeWidth={4}
                  paintOrder="stroke"
                  strokeLinejoin="round"
                >
                  {pin.label}
                </text>
                {/* 44 px touch target. */}
                <circle
                  cy={-14}
                  r={22}
                  fill="transparent"
                  role="button"
                  tabIndex={0}
                  aria-label={t.explore.mapPin(pin.label, n)}
                  className="cursor-pointer focus:outline-none"
                  onClick={() => onOpen(pin)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen(pin)}
                />
              </g>
            );
          })}
          {layout.scale.px > 0 && (
            <g transform={`translate(12 ${H - 14})`} className="stroke-fg" strokeWidth={1.5}>
              <path d={`M0 -4 V0 H${layout.scale.px.toFixed(1)} V-4`} fill="none" />
              <text x={layout.scale.px + 6} y={1} className="fill-muted stroke-none text-[11px]">
                {layout.scale.label}
              </text>
            </g>
          )}
          <g transform={`translate(${W - 20} 26)`} className="fill-fg">
            <path d="M0 -12 L5 4 L0 0 L-5 4 Z" />
            <text y={16} textAnchor="middle" className="text-[10px] font-bold">
              N
            </text>
          </g>
        </svg>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-rust" aria-hidden />
          {t.explore.mapMine}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border-2 border-rust" aria-hidden />
          {t.explore.mapFriends}
        </span>
      </div>
      {unplaced > 0 && <p className="text-[13px] text-muted">{t.explore.mapUnplaced(unplaced)}</p>}
    </div>
  );
}

/** Decorative contour lines: two hills drawn as wobbly rings, the same on every visit. */
function Contours() {
  const rings = useMemo(() => {
    const out: string[] = [];
    const hills = [
      { cx: W * 0.28, cy: H * 0.38, r: 26, n: 5 },
      { cx: W * 0.74, cy: H * 0.68, r: 22, n: 4 },
    ];
    for (const h of hills) {
      for (let i = 1; i <= h.n; i++) {
        const r = h.r * i;
        const pts: string[] = [];
        for (let a = 0; a <= 48; a++) {
          const th = (a / 48) * Math.PI * 2;
          const wob = 1 + 0.1 * Math.sin(3 * th + i) + 0.06 * Math.cos(5 * th - i * 0.7);
          pts.push(`${(h.cx + Math.cos(th) * r * wob * 1.35).toFixed(1)},${(h.cy + Math.sin(th) * r * wob).toFixed(1)}`);
        }
        out.push(`M${pts.join('L')}Z`);
      }
    }
    return out;
  }, []);
  return (
    <g className="stroke-line" fill="none" strokeWidth={1}>
      {rings.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </g>
  );
}
