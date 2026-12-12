import { activeBeta, CRUX_KINDS, isEditable, layerOfMarker, TACTICAL_KINDS, type MarkerKind } from '../../../model/edit';
import type { Project } from '../../../model/types';
import { t } from '../../../i18n';
import { useUi } from '../../../store/uiStore';
import { BottomSheet } from '../../../ui/BottomSheet';
import { MarkerIcon } from '../../../ui/markerGlyphs';
import { canvasPalette } from '../canvas/palette';

/** Picks the marker that the next taps on the wall will place. */
export function MarkerSheet({ open, onClose, project }: { open: boolean; onClose: () => void; project: Project }) {
  const setTool = useUi((s) => s.setTool);
  const beta = activeBeta(project);
  const pal = canvasPalette();
  const pick = (kind: MarkerKind) => {
    setTool({ type: 'marker', kind });
    onClose();
  };
  const group = (layer: 'tactics' | 'crux', kinds: readonly MarkerKind[]) => (
    <section className="flex flex-col gap-2">
      <h3 className="text-[13px] font-semibold text-muted">{t.layer[layer]}</h3>
      <div className="grid grid-cols-3 gap-2">
        {kinds.map((kind) => (
          <button
            key={kind}
            type="button"
            disabled={!isEditable(beta, layerOfMarker(kind))}
            onClick={() => pick(kind)}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-panel px-2 text-[14px] font-medium disabled:opacity-40"
            style={{ background: pal.markerFill[kind], color: pal.markerInk[kind] }}
          >
            <MarkerIcon kind={kind} className="size-4 shrink-0" />
            {t.marker[kind]}
          </button>
        ))}
      </div>
    </section>
  );
  return (
    <BottomSheet open={open} title={t.tools.pickMarker} onClose={onClose}>
      <div className="flex flex-col gap-4 pt-1">
        <p className="text-sm text-muted">{t.tools.markerHint}</p>
        {group('tactics', TACTICAL_KINDS)}
        {group('crux', CRUX_KINDS)}
      </div>
    </BottomSheet>
  );
}
