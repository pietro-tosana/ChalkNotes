import { useEffect } from 'react';
import { deleteMarker, deleteNode, holdsFor, NOTE_MAX, updateMarker, updateNode } from '../../../model/edit';
import type { Limb, Project } from '../../../model/types';
import { t } from '../../../i18n';
import { beginBatch, endBatch, useDocument } from '../../../store/documentStore';
import { useUi } from '../../../store/uiStore';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button } from '../../../ui/Button';
import { TrashIcon } from '../../../ui/icons';
import { Stepper } from '../../../ui/Stepper';
import { HoldGlyph } from '../../../ui/holdGlyphs';
import { LimbIcon } from './LimbIcon';
import { selectedItem } from './selected';

const LIMBS: readonly Limb[] = ['LH', 'RH', 'LF', 'RF'];

/** Details of the selected node or marker: one sheet, no nested menus. */
export function ItemSheet({ open, onClose, project }: { open: boolean; onClose: () => void; project: Project }) {
  const selection = useUi((s) => s.selection);
  const select = useUi((s) => s.select);
  const edit = useDocument((s) => s.edit);
  const item = selectedItem(project, selection);
  // A note being typed is one undo step; close it even if the sheet goes away without a blur.
  useEffect(() => {
    if (!open) endBatch();
    return endBatch;
  }, [open]);
  if (!item) return null;

  const remove = () => {
    if (item.type === 'node') edit((p) => deleteNode(p, item.node.id));
    else edit((p) => deleteMarker(p, item.marker.id));
    select(null);
    onClose();
  };

  const note = item.type === 'node' ? item.node.note : item.marker.note;
  const setNote = (value: string) =>
    item.type === 'node'
      ? edit((p) => updateNode(p, item.node.id, { note: value }))
      : edit((p) => updateMarker(p, item.marker.id, { note: value }));

  const title = item.type === 'node' ? t.limb[item.node.limb] : t.marker[item.marker.kind];

  return (
    <BottomSheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <Button variant="danger" block onClick={remove}>
          <TrashIcon />
          {t.item.delete}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        {item.type === 'node' && (
          <>
            <section className="flex flex-col gap-2">
              <h3 className="font-label text-[13px] font-medium tracking-[0.16em] uppercase">{t.item.limb}</h3>
              <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t.item.limb}>
                {LIMBS.map((limb) => (
                  <button
                    key={limb}
                    type="button"
                    role="radio"
                    aria-checked={item.node.limb === limb}
                    aria-label={t.limb[limb]}
                    onClick={() => edit((p) => updateNode(p, item.node.id, { limb }))}
                    className={`flex min-h-11 flex-col items-center justify-center border-[1.5px] font-label text-[11px] font-medium tracking-[0.06em] uppercase ${
                      item.node.limb === limb ? 'border-accent bg-accent text-on-accent' : 'border-fg bg-panel'
                    }`}
                  >
                    <LimbIcon limb={limb} />
                    {t.limb[limb]}
                  </button>
                ))}
              </div>
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="font-label text-[13px] font-medium tracking-[0.16em] uppercase">{t.item.hold}</h3>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={t.item.hold}>
                {holdsFor(item.node.limb).map((hold) => (
                  <button
                    key={hold}
                    type="button"
                    role="radio"
                    aria-checked={item.node.hold === hold}
                    onClick={() => edit((p) => updateNode(p, item.node.id, { hold }))}
                    className={`flex min-h-16 flex-col items-center justify-center gap-0.5 border-[1.5px] px-0.5 font-label text-[11px] leading-tight font-medium tracking-[0.04em] uppercase ${
                      item.node.hold === hold ? 'border-accent bg-accent text-on-accent' : 'border-fg bg-panel text-fg'
                    }`}
                  >
                    <HoldGlyph
                      hold={hold}
                      size={30}
                      color={item.node.hold === hold ? 'var(--color-on-accent)' : `var(--color-limb-${item.node.limb[0] === 'L' ? 'l' : 'r'})`}
                      paper={item.node.hold === hold ? 'var(--color-accent)' : 'var(--color-paper)'}
                    />
                    {t.hold[hold]}
                  </button>
                ))}
              </div>
            </section>
            <Stepper
              label={t.item.move}
              value={item.node.move}
              min={1}
              decreaseLabel={t.item.decrease}
              increaseLabel={t.item.increase}
              onChange={(move) => edit((p) => updateNode(p, item.node.id, { move }))}
            />
          </>
        )}

        {item.type === 'marker' && (
          <Stepper
            label={item.marker.layer === 'tactics' ? t.item.afterMove : t.item.move}
            value={(item.marker.layer === 'tactics' ? item.marker.afterMove : item.marker.move) ?? 0}
            min={0}
            minText={t.item.moveNone}
            decreaseLabel={t.item.decrease}
            increaseLabel={t.item.increase}
            onChange={(move) => edit((p) => updateMarker(p, item.marker.id, { move }))}
          />
        )}

        <label className="flex flex-col gap-1">
          <span className="flex justify-between font-label text-[13px] font-medium tracking-[0.16em] uppercase">
            {t.item.note}
            <span className="text-sm text-muted tabular-nums">
              {note?.length ?? 0}/{NOTE_MAX}
            </span>
          </span>
          <textarea
            rows={3}
            maxLength={NOTE_MAX}
            value={note ?? ''}
            placeholder={t.item.notePlaceholder}
            className="ruled border-[1.5px] border-fg bg-paper px-3 py-1 font-note text-[22px] leading-[30px] text-limb-l placeholder:text-muted/70"
            onFocus={beginBatch}
            onBlur={endBatch}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>
    </BottomSheet>
  );
}

