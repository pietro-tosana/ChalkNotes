import { activeBeta, CRUX_KINDS, isEditable, layerOfMarker, TACTICAL_KINDS, type MarkerKind } from '../../../model/edit';
import type { Project } from '../../../model/types';
import { t } from '../../../i18n';
import { useUi } from '../../../store/uiStore';
import { BottomSheet } from '../../../ui/BottomSheet';
import { MARKER_COLOR, MARKER_TEXT } from '../canvas/items';

/** Picks the marker that the next taps on the wall will place. */
export function MarkerSheet({ open, onClose, project }: { open: boolean; onClose: () => void; project: Project }) {
  const setTool = useUi((s) => s.setTool);
  const beta = activeBeta(project);
  const pick = (kind: MarkerKind) => {
    setTool({ type: 'marker', kind });
    onClose();
  };
  const group = (layer: 'tactics' | 'crux', kinds: readonly MarkerKind[]) => (
    <section className="flex flex-col gap-2">
      <h3 className="font-label text-[13px] font-medium tracking-[0.16em] uppercase">{t.layer[layer]}</h3>
      <div className="grid grid-cols-3 gap-2">
        {kinds.map((kind) => (
          <button
            key={kind}
            type="button"
            disabled={!isEditable(beta, layerOfMarker(kind))}
            onClick={() => pick(kind)}
            className="min-h-11 border-[1.5px] border-fg px-2 font-label text-[14px] font-medium tracking-[0.08em] uppercase disabled:opacity-40"
            style={{ background: MARKER_COLOR[kind], color: MARKER_TEXT[kind] }}
          >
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
