// SPDX-License-Identifier: AGPL-3.0-only
import { resetLimbColors, setLimbColor } from '../../../model/edit';
import type { LimbColorName, Project } from '../../../model/types';
import { t } from '../../../i18n';
import { useDocument } from '../../../store/documentStore';
import { defaultLimbColors, routeLimbColors, usePrefs } from '../../../store/prefs';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button } from '../../../ui/Button';
import { ColorRow } from '../../../ui/ColorRow';

/**
 * The side colours of this route, so the holds stand out on its photo or sheet (tools › Colours).
 * They start from the device defaults (Profile › Settings) and can go back to them.
 */
export function ColorsSheet({ open, onClose, project }: { open: boolean; onClose: () => void; project: Project }) {
  const prefs = usePrefs();
  const edit = useDocument((s) => s.edit);
  const colors = routeLimbColors(project, prefs);
  const dark = prefs.theme === 'dark';
  const pick = (side: 'left' | 'right') => (c: LimbColorName) => edit((p) => setLimbColor(p, side, c, defaultLimbColors(prefs)));
  return (
    <BottomSheet open={open} title={t.bg.routeColors} onClose={onClose}>
      <section className="flex flex-col gap-1 pt-1" aria-label={t.bg.routeColors} data-testid="route-colors">
        <p className="text-sm text-muted">{t.bg.routeColorsHint}</p>
        <ColorRow className="pt-2" label={t.settings.leftColor} value={colors.left} other={colors.right} dark={dark} onChange={pick('left')} />
        <ColorRow className="pt-2" label={t.settings.rightColor} value={colors.right} other={colors.left} dark={dark} onChange={pick('right')} />
        {project.limbColors && (
          <Button className="mt-2" onClick={() => edit(resetLimbColors)}>
            {t.bg.useDefaults}
          </Button>
        )}
      </section>
    </BottomSheet>
  );
}
