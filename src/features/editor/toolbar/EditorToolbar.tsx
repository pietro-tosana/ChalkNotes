// SPDX-License-Identifier: AGPL-3.0-only
import type { ReactNode } from 'react';
import { uiState } from '../../../db/uiState';
import { activeBeta, CRUX_KINDS, deleteMarker, deleteNode, isEditable, layerOfMarker, TACTICAL_KINDS, type MarkerKind } from '../../../model/edit';
import { sectionAt, type Section } from '../../../model/section';
import { lastMove } from '../../../model/sequence';
import type { Beta, Limb, Project } from '../../../model/types';
import { t } from '../../../i18n';
import { useDocument } from '../../../store/documentStore';
import { sameTool, useUi, type Tool } from '../../../store/uiStore';
import { Button, IconButton } from '../../../ui/Button';
import {
  ChevronDownIcon,
  CloseIcon,
  ImageIcon,
  LayersIcon,
  NextIcon,
  PencilIcon,
  PrevIcon,
  SlidersIcon,
  TrashIcon,
} from '../../../ui/icons';
import { LimbIcon } from './LimbIcon';
import { MarkerIcon } from '../../../ui/markerGlyphs';
import { canvasPalette } from '../canvas/palette';
import { markerName, selectedItem } from './selected';

export type SheetName = 'background' | 'colors' | 'layers' | 'item';

const LIMBS: readonly Limb[] = ['LH', 'RH', 'LF', 'RF'];

const toggleCls = (on: boolean) => (on ? 'bg-accent text-on-accent' : 'text-fg');

/** Every marker, in the order of the strip: tactics first, then the crux layer. */
const MARKERS: readonly MarkerKind[] = [...TACTICAL_KINDS, ...CRUX_KINDS];

export function hideBar(hidden: boolean) {
  useUi.getState().setBarHidden(hidden);
  void uiState.setBarHidden(hidden);
}

/**
 * Bottom thumb zone: the four limbs (tap to arm, tap again to disarm) and the tools switch;
 * above them, every marker in a strip that scrolls sideways (symbol and name).
 * The tools switch opens layers, background and hide above that; a selected item shows its
 * actions there instead.
 */
export function EditorToolbar({ project, onSheet }: { project: Project; onSheet: (s: SheetName) => void }) {
  const tool = useUi((s) => s.tool);
  const setTool = useUi((s) => s.setTool);
  const selection = useUi((s) => s.selection);
  const select = useUi((s) => s.select);
  const toolsOpen = useUi((s) => s.toolsOpen);
  const setToolsOpen = useUi((s) => s.setToolsOpen);
  const beta = activeBeta(project);
  const item = selectedItem(project, selection);
  const sectionIndex = useUi((s) => s.section);
  const section = sectionIndex === null ? null : sectionAt(beta, sectionIndex);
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
              ? [
                  t.limb[item.node.limb],
                  item.node.match !== undefined
                    ? t.item.movesShort(item.node.move, item.node.match)
                    : t.item.moveShort(item.node.move),
                  item.node.hold !== 'generic' && t.hold[item.node.hold],
                ]
                  .filter(Boolean)
                  .join(' · ')
              : [
                  markerName(project, item.marker),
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
      ) : section ? (
        <SectionRow beta={beta} section={section} />
      ) : (
        <>
          {toolsOpen && (
            <div className="grid grid-cols-4 gap-1.5" id="editor-tools">
              <ToolButton on={false} onClick={() => onSheet('layers')} icon={<LayersIcon />} label={t.tools.layers} />
              <ToolButton on={false} onClick={() => onSheet('background')} icon={<ImageIcon />} label={t.editor.background} />
              <ToolButton on={false} onClick={() => onSheet('colors')} icon={<SidesSwatch />} label={t.tools.colors} />
              <ToolButton on={false} onClick={() => hideBar(true)} icon={<ChevronDownIcon />} label={t.tools.hide} />
            </div>
          )}
          <MarkerStrip beta={beta} active={markerTool?.kind ?? null} onPick={(kind) => toggle({ type: 'marker', kind })} />
        </>
      )}

      <div className="flex gap-1 rounded-2xl border border-line bg-page p-1">
        <div className="grid flex-1 grid-cols-4 gap-1" role="group" aria-label={t.tools.limbs} data-tour="editor-limbs">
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
          aria-label={t.tools.label}
          aria-expanded={toolsOpen}
          aria-controls="editor-tools"
          data-tour="editor-tools"
          onClick={() => setToolsOpen(!toolsOpen)}
          className={`flex min-h-13 w-11 items-center justify-center rounded-xl ${toggleCls(toolsOpen)}`}
        >
          <SlidersIcon className="size-5" />
        </button>
      </div>
    </nav>
  );
}

/** The section on show (from the route line): its moves and notes, one section down or up, the whole route. */
function SectionRow({ beta, section }: { beta: Beta; section: Section }) {
  const goTo = useUi((s) => s.goToSection);
  const setSection = useUi((s) => s.setSection);
  const notes = beta.nodes
    .filter((n) => section.ids.has(n.id) && n.note)
    .sort((a, b) => a.move - b.move)
    .map((n) => n.note);
  return (
    <div className="flex min-h-11 items-center gap-1" data-testid="section">
      <IconButton label={t.section.prev} disabled={section.index === 0} onClick={() => goTo(section.index - 1)} className="rounded-xl bg-panel-2 disabled:opacity-35">
        <PrevIcon />
      </IconButton>
      <div className="min-w-0 flex-1 px-1 text-center leading-tight" aria-live="polite">
        <p className="truncate text-[15px] font-semibold">
          {t.section.moves(section.from, section.to)} <span className="font-normal text-muted">/ {lastMove(beta)}</span>
        </p>
        {notes.length > 0 && <p className="truncate font-serif text-[15px] text-fg/85 italic">{notes.join(' · ')}</p>}
      </div>
      <IconButton
        label={t.section.next}
        disabled={section.index >= section.count - 1}
        onClick={() => goTo(section.index + 1)}
        className="rounded-xl bg-panel-2 disabled:opacity-35"
      >
        <NextIcon />
      </IconButton>
      <IconButton label={t.section.close} onClick={() => setSection(null)}>
        <CloseIcon />
      </IconButton>
    </div>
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
      className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[12px] leading-tight font-semibold disabled:opacity-40 [&>svg]:size-4 [&>svg]:shrink-0 ${on ? 'bg-accent text-on-accent' : 'bg-panel-2 text-fg'}`}
    >
      {icon}
      <span className="max-w-full truncate">{label}</span>
    </button>
  );
}

/**
 * Every marker in one row that scrolls sideways: the symbol in its wall badge, then the name. The
 * wall shows only the symbol. Tap to arm (the next taps on the wall place it), tap again to disarm.
 */
function MarkerStrip({ beta, active, onPick }: { beta: Beta; active: MarkerKind | null; onPick: (kind: MarkerKind) => void }) {
  const pal = canvasPalette();
  return (
    <div
      className="-mx-2.5 flex snap-x gap-1.5 overflow-x-auto px-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label={t.tools.markers}
      data-testid="marker-strip"
      data-tour="editor-markers"
    >
      {MARKERS.map((kind) => {
        const on = active === kind;
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={on}
            disabled={!isEditable(beta, layerOfMarker(kind))}
            onClick={() => onPick(kind)}
            className={`flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full py-1 pr-3.5 pl-1.5 text-[14px] font-semibold whitespace-nowrap disabled:opacity-40 ${on ? 'bg-accent text-on-accent' : 'bg-panel-2 text-fg'}`}
          >
            <span
              className="flex size-7 items-center justify-center rounded-full border border-line"
              style={{ background: pal.markerFill[kind], color: pal.markerInk[kind] }}
            >
              <MarkerIcon kind={kind} className="size-4" />
            </span>
            {t.marker[kind]}
          </button>
        );
      })}
    </div>
  );
}

/** The route's two side colours, as the icon of the Colours tool. */
function SidesSwatch() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <circle cx="8.5" cy="12" r="6" fill="var(--color-limb-l)" />
      <circle cx="15.5" cy="12" r="6" fill="var(--color-limb-r)" stroke="var(--color-panel-2)" strokeWidth="1.5" />
    </svg>
  );
}
