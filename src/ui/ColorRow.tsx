// SPDX-License-Identifier: AGPL-3.0-only
import { t } from '../i18n';
import { LIMB_HEX, LIMB_HEX_DARK, LIMB_PALETTE, type LimbColorName } from '../store/prefs';

/** One swatch per colour of the palette; the other side's colour is marked, and picking it swaps the two. */
export function ColorRow({
  label,
  value,
  other,
  dark,
  onChange,
  className = 'px-4 pt-3 pb-2',
}: {
  className?: string;
  label: string;
  value: LimbColorName;
  other: LimbColorName;
  dark: boolean;
  onChange: (c: LimbColorName) => void;
}) {
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-semibold text-fg">{label}</span>
        <span className="text-[13px] text-muted">{t.settings.colors[value]}</span>
      </div>
      <div className="mt-1 grid grid-cols-7" role="radiogroup" aria-label={label}>
        {LIMB_PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={c === value}
            aria-label={t.settings.colors[c]}
            onClick={() => onChange(c)}
            className="flex min-h-11 min-w-11 items-center justify-center"
          >
            <span
              className={`block size-8 rounded-full ${c === value ? 'ring-3 ring-fg ring-offset-2 ring-offset-panel' : c === other ? 'opacity-35' : ''}`}
              style={{ background: (dark ? LIMB_HEX_DARK : LIMB_HEX)[c] }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
