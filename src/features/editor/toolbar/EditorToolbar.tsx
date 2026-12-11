import { activeBeta, deleteMarker, deleteNode, isEditable } from '../../../model/edit';
import { playbackSteps } from '../../../model/playback';
import type { Limb, Project } from '../../../model/types';
import { t } from '../../../i18n/it';
import { useDocument } from '../../../store/documentStore';
import { sameTool, useUi, type Tool } from '../../../store/uiStore';
import { Button, IconButton } from '../../../ui/Button';
import { CloseIcon, FitIcon, PencilIcon, PlayIcon, TrashIcon } from '../../../ui/icons';
import { LimbIcon } from './LimbIcon';
import { selectedItem } from './selected';

export type SheetName = 'background' | 'layers' | 'markers' | 'item';

const LIMBS: readonly Limb[] = ['LH', 'RH', 'LF', 'RF'];

const toggleCls = (on: boolean) =>
  on ? 'border-2 border-accent bg-accent text-accent-ink font-semibold' : 'border-2 border-line bg-panel-2 text-chalk';

/**
 * Bottom thumb zone. Bottom row: the four limbs (tap to arm, tap again to disarm).
 * Row above: the selected item's actions, or the other tools.
 */
export function EditorToolbar({ project, onSheet }: { project: Project; onSheet: (s: SheetName) => void }) {
  const tool = useUi((s) => s.tool);
  const setTool = useUi((s) => s.setTool);
  const sameMove = useUi((s) => s.sameMove);
  const setSameMove = useUi((s) => s.setSameMove);
  const selection = useUi((s) => s.selection);
  const select = useUi((s) => s.select);
  const requestFit = useUi((s) => s.requestFit);
  const startPlayback = useUi((s) => s.startPlayback);
  const beta = activeBeta(project);
  const item = selectedItem(project, selection);
  const movementOn = isEditable(beta, 'movement');
  const canPlay = playbackSteps(beta).length > 0;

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
    <nav className="pb-safe flex flex-col gap-2 border-t border-line bg-panel px-2 pt-2" aria-label={t.tools.label}>
      {item ? (
        <div className="flex items-center gap-1" data-testid="inspector">
          <p className="min-w-0 flex-1 truncate pl-2 text-base font-semibold">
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
        <div className="grid grid-cols-[1fr_1fr_1fr_1fr_auto_auto] gap-1.5">
          <button
            type="button"
            aria-pressed={sameMove}
            disabled={!movementOn}
            onClick={() => setSameMove(!sameMove)}
            className={`min-h-12 rounded-xl px-1 text-sm leading-tight font-semibold disabled:opacity-40 ${toggleCls(sameMove)}`}
          >
            {t.tools.sameMove}
          </button>
          <button
            type="button"
            aria-pressed={!!markerTool}
            onClick={() => (markerTool ? setTool(null) : onSheet('markers'))}
            className={`min-h-12 rounded-xl px-1 text-sm font-semibold ${toggleCls(!!markerTool)}`}
          >
            {markerTool ? t.marker[markerTool.kind] : t.tools.markers}
          </button>
          <button type="button" onClick={() => onSheet('layers')} className={`min-h-12 rounded-xl px-1 text-sm font-semibold ${toggleCls(false)}`}>
            {t.tools.layers}
          </button>
          <button
            type="button"
            onClick={() => onSheet('background')}
            className={`min-h-12 rounded-xl px-1 text-sm font-semibold ${toggleCls(false)}`}
          >
            {t.editor.background}
          </button>
          <IconButton label={t.editor.fit} onClick={requestFit} className="border-2 border-line bg-panel-2">
            <FitIcon />
          </IconButton>
          <IconButton
            label={t.playback.start}
            title={t.playback.startHint}
            disabled={!canPlay}
            onClick={startPlayback}
            className="bg-accent text-accent-ink! active:brightness-90 disabled:opacity-40"
          >
            <PlayIcon />
          </IconButton>
        </div>
      )}

      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={t.tools.limbs}>
        {LIMBS.map((limb) => {
          const on = tool?.type === 'node' && tool.limb === limb;
          return (
            <button
              key={limb}
              type="button"
              aria-pressed={on}
              disabled={!movementOn}
              onClick={() => toggle({ type: 'node', limb })}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-sm leading-tight font-semibold disabled:opacity-40 ${toggleCls(on)}`}
            >
              <LimbIcon limb={limb} size={20} />
              {t.limb[limb]}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
