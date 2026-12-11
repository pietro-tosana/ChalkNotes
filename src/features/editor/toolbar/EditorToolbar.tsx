import type { ReactNode } from 'react';
import { uiState } from '../../../db/uiState';
import { activeBeta, deleteMarker, deleteNode, isEditable } from '../../../model/edit';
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
import { selectedItem } from './selected';

export type SheetName = 'background' | 'layers' | 'markers' | 'item';

const LIMBS: readonly Limb[] = ['LH', 'RH', 'LF', 'RF'];

const toggleCls = (on: boolean) =>
  on ? 'border-accent bg-accent text-on-accent' : 'border-fg bg-panel text-fg';

export function hideBar(hidden: boolean) {
  useUi.getState().setBarHidden(hidden);
  void uiState.setBarHidden(hidden);
}

/**
 * Bottom thumb zone, one slim row: the four limbs (tap to arm, tap again to disarm),
 * "same move" and the tools switch. The tools row (markers, layers, background, hide)
 * opens above it on demand; a selected item shows its actions there instead.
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
    <nav className="pb-safe-tab flex flex-col gap-1.5 border-t-2 border-fg bg-panel-2 px-1.5 pt-1.5" aria-label={t.tools.label}>
      {item ? (
        <div className="flex items-center gap-1" data-testid="inspector">
          <p className="min-w-0 flex-1 truncate pl-2 font-hand text-[18px] font-bold">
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
          <IconButton label={t.item.delete} onClick={remove} className="bg-panel-2">
            <TrashIcon />
          </IconButton>
          <IconButton label={t.item.deselect} onClick={() => select(null)}>
            <CloseIcon />
          </IconButton>
        </div>
      ) : (
        toolsOpen && (
          <div className="grid grid-cols-4 gap-1" id="editor-tools">
            <ToolButton
              on={!!markerTool}
              onClick={() => (markerTool ? setTool(null) : onSheet('markers'))}
              icon={<FlagIcon />}
              label={markerTool ? t.marker[markerTool.kind] : t.tools.markers}
            />
            <ToolButton on={false} onClick={() => onSheet('layers')} icon={<LayersIcon />} label={t.tools.layers} />
            <ToolButton on={false} onClick={() => onSheet('background')} icon={<ImageIcon />} label={t.editor.background} />
            <ToolButton on={false} onClick={() => hideBar(true)} icon={<ChevronDownIcon />} label={t.tools.hide} />
          </div>
        )
      )}

      <div className="flex gap-1">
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
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 border-[1.5px] px-0.5 font-label text-[11px] leading-tight font-medium tracking-[0.06em] uppercase disabled:opacity-40 ${toggleCls(on)}`}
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
          className={`min-h-12 w-12 border-[1.5px] font-label text-[11px] leading-tight font-medium tracking-[0.04em] uppercase disabled:opacity-40 ${toggleCls(sameMove)}`}
        >
          {t.tools.sameMoveShort}
        </button>
        <button
          type="button"
          aria-label={t.tools.label}
          aria-expanded={toolsOpen}
          aria-controls="editor-tools"
          onClick={() => setToolsOpen(!toolsOpen)}
          className={`flex min-h-12 w-12 items-center justify-center border-[1.5px] ${toggleCls(toolsOpen)}`}
        >
          <SlidersIcon className="size-5" />
        </button>
      </div>
    </nav>
  );
}

function ToolButton({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on || undefined}
      onClick={onClick}
      className={`flex min-h-11 items-center justify-center gap-1 border-[1.5px] px-1 font-label text-[12px] font-medium tracking-[0.06em] uppercase [&>svg]:size-4 [&>svg]:shrink-0 ${toggleCls(on)}`}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}
