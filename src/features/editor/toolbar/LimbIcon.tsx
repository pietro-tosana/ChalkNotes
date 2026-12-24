// SPDX-License-Identifier: AGPL-3.0-only
import { isFoot } from '../../../model/edit';
import type { Limb } from '../../../model/types';

/** Same coding as the canvas: hands filled circle, feet thick square; blue left, orange right. */
export function LimbIcon({ limb, size = 22 }: { limb: Limb; size?: number }) {
  const color = limb === 'LH' || limb === 'LF' ? 'var(--color-limb-l)' : 'var(--color-limb-r)';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {isFoot(limb) ? (
        <rect x="4" y="4" width="16" height="16" rx="2" fill="none" stroke={color} strokeWidth="4" />
      ) : (
        <circle cx="12" cy="12" r="9" fill={color} />
      )}
    </svg>
  );
}
