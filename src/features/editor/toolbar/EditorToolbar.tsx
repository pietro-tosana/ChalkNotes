import type { ReactNode } from 'react';
import { uiState } from '../../../db/uiState';
import { activeBeta, deleteMarker, deleteNode, isEditable, layerOfMarker, type MarkerKind } from '../../../model/edit';
import type { Limb, Project } from '../../../model/types';
import { t } from '../../../i18n';
import { useDocument } from '../../../store/documentStore';
import { sameTool, useUi, type Tool } from '../../../store/uiStore';
import { Button, IconButton } from '../../../ui/Button';
import {
  ChevronDownIcon,
  CloseIcon,
  FlagIcon,
  ImageIcon,
  LayersIcon,
  PencilIcon,
  SlidersIcon,
  TrashIcon,
} from '../../../ui/icons';
import { LimbIcon } from './LimbIcon';
import { MarkerIcon } from '../../../ui/markerGlyphs';
import { selectedItem } from './selected';

export type SheetName = 'background' | 'layers' | 'markers' | 'item';

const LIMBS: readonly Limb[] = ['LH', 'RH', 'LF', 'RF'];

const toggleCls = (on: boolean) => (on ? 'bg-accent text-on-accent' : 'text-fg');

/** The markers used most at the crag, one tap away; the others live in the Markers sheet. */
const QUICK_MARKERS: readonly { kind: MarkerKind }[] = [{ kind: 'clip' }, { kind: 'rest' }, { kind: 'fall' }];

export function hideBar(hidden: boolean) {
  useUi.getState().setBarHidden(hidden);
  void uiState.setBarHidden(hidden);
}

/**
 * Bottom thumb zone: the four limbs (tap to arm, tap again to disarm), "same move" and the
 * tools switch; above them, the common markers one tap away (clip, rest, fall, more…).
 * The tools switch opens layers, background and hide above that; a selected item shows its
 * actions there instead.
 */
export function EditorToolbar({ project, onSheet }: { project: Project; onSheet: (s: SheetName) => void }) {
  const tool = useUi((s) => s.tool);
  const setTool = useUi((s) => s.setTool);
  const sameMove = useUi((s) => s.sameMove);
  const setSameMove = useUi((s) => s.setSameMove);
  const selection = useUi((s) => s.selection);
  const select = useUi((s) => s.select);
  const toolsOpen = useUi((s) => s.toolsOpen);
  const setToolsOpen = useUi((s) => s.setToolsOpen);
  const beta = activeBeta(project);
  const item = selectedItem(project, selection);
  const movementOn = isEditable(beta, 'movement');

  const toggle = (next: Tool) => setTool(sameTool(tool, next) ? null : next);
  const markerTool = tool?.type === 'marker' ? tool : null;

  const remove = () => {
    if (!item) return;
    const { edit } = useDocument.getState();
    if (item.type === 'node') edit((p) => deleteNode(p, item.node.id));
    else edit((p) => deleteMarker(p, item.marker.id));
    select(null);
  };

  return (
    <nav className="pb-safe-tab flex flex-col gap-2 border-t border-line bg-panel px-2.5 pt-2" aria-label={t.tools.label}>
      {item ? (
        <div className="flex items-center gap-1" data-testid="inspector">
          <p className="min-w-0 flex-1 truncate pl-1 text-[15px] font-semibold">
            {item.type === 'node'
              ? [t.limb[item.node.limb], t.item.moveShort(item.node.move), item.node.hold !== 'generic' && t.hold[item.node.hold]]
                  .filter(Boolean)
                  .join(' · ')
              : [
                  t.marker[item.marker.kind],
                  item.marker.layer === 'tactics' && item.marker.afterMove && t.item.afterShort(item.marker.afterMove),
                  item.marker.layer === 'crux' && item.marker.move && t.item.moveShort(item.marker.move),
                ]
                  .filter(Boolean)
                  .join(' · ')}
          </p>
          <Button onClick={() => onSheet('item')}>
            <PencilIcon />
            {t.item.edit}
          </Button>
          <IconButton label={t.item.delete} onClick={remove} className="text-danger">
            <TrashIcon />
          </IconButton>
          <IconButton label={t.item.deselect} onClick={() => select(null)}>
            <CloseIcon />
          </IconButton>
        </div>
      ) : (
        <>
          {toolsOpen && (
            <div className="grid grid-cols-3 gap-1.5" id="editor-tools">
              <ToolButton on={false} onClick={() => onSheet('layers')} icon={<LayersIcon />} label={t.tools.layers} />
              <ToolButton on={false} onClick={() => onSheet('background')} icon={<ImageIcon />} label={t.editor.background} />
              <ToolButton on={false} onClick={() => hideBar(true)} icon={<ChevronDownIcon />} label={t.tools.hide} />
            </div>
          )}
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={t.tools.markers}>
            {QUICK_MARKERS.map(({ kind }) => (
              <ToolButton
                key={kind}
                on={markerTool?.kind === kind}
                disabled={!isEditable(beta, layerOfMarker(kind))}
                onClick={() => toggle({ type: 'marker', kind })}
                icon={<MarkerIcon kind={kind} className={kind === 'fall' && markerTool?.kind !== kind ? 'text-rust' : undefined} />}
                label={t.marker[kind]}
              />
            ))}
            <ToolButton
              on={!!markerTool && !QUICK_MARKERS.some((q) => q.kind === markerTool.kind)}
              onClick={() => (markerTool && !QUICK_MARKERS.some((q) => q.kind === markerTool.kind) ? setTool(null) : onSheet('markers'))}
              icon={<FlagIcon />}
              label={markerTool && !QUICK_MARKERS.some((q) => q.kind === markerTool.kind) ? t.marker[markerTool.kind] : t.tools.markers}
            />
          </div>
        </>
      )}

      <div className="flex gap-1 rounded-2xl border border-line bg-page p-1">
        <div className="grid flex-1 grid-cols-4 gap-1" role="group" aria-label={t.tools.limbs}>
          {LIMBS.map((limb) => {
            const on = tool?.type === 'node' && tool.limb === limb;
            return (
              <button
                key={limb}
                type="button"
                aria-pressed={on}
                disabled={!movementOn}
                onClick={() => toggle({ type: 'node', limb })}
                className={`flex min-h-13 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[12px] leading-tight font-semibold disabled:opacity-40 ${toggleCls(on)}`}
              >
                <LimbIcon limb={limb} size={18} />
                {t.limb[limb]}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-pressed={sameMove}
          aria-label={t.tools.sameMove}
          disabled={!movementOn}
          onClick={() => setSameMove(!sameMove)}
          className={`min-h-13 w-13 rounded-xl text-[12px] leading-tight font-semibold disabled:opacity-40 ${toggleCls(sameMove)}`}
        >
          {t.tools.sameMoveShort}
        </button>
        <button
          type="button"
          aria-label={t.tools.label}
          aria-expanded={toolsOpen}
          aria-controls="editor-tools"
          onClick={() => setToolsOpen(!toolsOpen)}
          className={`flex min-h-13 w-11 items-center justify-center rounded-xl ${toggleCls(toolsOpen)}`}
        >
          <SlidersIcon className="size-5" />
        </button>
      </div>
    </nav>
  );
}

function ToolButton({
  on,
  onClick,
  icon,
  label,
  disabled,
}: {
  on: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-[13px] font-semibold disabled:opacity-40 [&>svg]:size-4 [&>svg]:shrink-0 ${on ? 'bg-accent text-on-accent' : 'bg-panel-2 text-fg'}`}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}
