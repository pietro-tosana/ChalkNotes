// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect } from 'react';
import {
  activeBeta,
  deleteMarker,
  deleteNode,
  holdsFor,
  isFoot,
  moveMatch,
  moveNode,
  NOTE_MAX,
  setMatched,
  setTogether,
  updateMarker,
  updateNode,
} from '../../../model/edit';
import { companyOf, compactMoves, lastMoveFor } from '../../../model/sequence';
import type { Limb, Project } from '../../../model/types';
import { t } from '../../../i18n';
import { beginBatch, endBatch, useDocument } from '../../../store/documentStore';
import { useUi } from '../../../store/uiStore';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button } from '../../../ui/Button';
import { CheckIcon, TrashIcon } from '../../../ui/icons';
import { Stepper } from '../../../ui/Stepper';
import { HoldGlyph } from '../../../ui/holdGlyphs';
import { LimbIcon } from './LimbIcon';
import { markerName, selectedItem } from './selected';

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

  const title = item.type === 'node' ? t.limb[item.node.limb] : markerName(project, item.marker);
  // A hand matches (the other hand joins the hold), a foot swaps (the other foot takes it over).
  const foot = item.type === 'node' && isFoot(item.node.limb);

  // Automatic numbering: a new number moves the hold in the sequence and the others make room.
  const beta = activeBeta(project);
  const auto = beta.numbering === 'auto';
  const tidied = auto && item.type === 'node' ? compactMoves(beta) : null;
  const company = tidied && item.type === 'node' ? companyOf(tidied, item.node.id) : null;
  const maxMove = (match: boolean) => (tidied && item.type === 'node' ? lastMoveFor(tidied, item.node.id, match) : undefined);

  return (
    <BottomSheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        // Every choice is saved as it is made: "Done" is the big, expected way out, delete stays aside.
        <div className="flex gap-2">
          <Button variant="secondary" onClick={remove} className="shrink-0 text-danger">
            <TrashIcon />
            {t.item.delete}
          </Button>
          <Button variant="primary" className="flex-1" onClick={onClose}>
            <CheckIcon />
            {t.item.done}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        {item.type === 'node' && (
          <>
            <section className="flex flex-col gap-2">
              <h3 className="text-[13px] font-semibold text-muted">{t.item.limb}</h3>
              <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t.item.limb}>
                {LIMBS.map((limb) => (
                  <button
                    key={limb}
                    type="button"
                    role="radio"
                    aria-checked={item.node.limb === limb}
                    aria-label={t.limb[limb]}
                    onClick={() => edit((p) => updateNode(p, item.node.id, { limb }))}
                    className={`flex min-h-11 flex-col items-center justify-center rounded-xl border text-[11px] font-medium ${
                      item.node.limb === limb ? 'border-accent bg-accent text-on-accent' : 'border-line bg-panel'
                    }`}
                  >
                    <LimbIcon limb={limb} />
                    {t.limb[limb]}
                  </button>
                ))}
              </div>
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="text-[13px] font-semibold text-muted">{t.item.hold}</h3>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={t.item.hold}>
                {holdsFor(item.node.limb).map((hold) => (
                  <button
                    key={hold}
                    type="button"
                    role="radio"
                    aria-checked={item.node.hold === hold}
                    onClick={() => edit((p) => updateNode(p, item.node.id, { hold }))}
                    className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 text-[11px] leading-tight font-medium ${
                      item.node.hold === hold ? 'border-accent bg-accent-soft font-semibold text-accent ring-1 ring-accent' : 'border-line bg-panel text-fg'
                    }`}
                  >
                    <HoldGlyph
                      hold={hold}
                      limb={item.node.limb}
                      size={30}
                      color={`var(--color-limb-${item.node.limb[0] === 'L' ? 'l' : 'r'})`}
                      paper={item.node.hold === hold ? 'var(--color-accent-soft)' : 'var(--color-panel)'}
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
              max={maxMove(false)}
              decreaseLabel={t.item.decrease}
              increaseLabel={t.item.increase}
              onPressStart={beginBatch}
              onPressEnd={endBatch}
              onChange={(move) => edit((p) => (auto ? moveNode(p, item.node.id, move) : updateNode(p, item.node.id, { move })))}
            />
            {company && (
              <label className="-mt-2 flex min-h-11 items-center justify-between gap-3">
                <span className="flex flex-col">
                  <span className="text-[15px] font-semibold">{t.item.together}</span>
                  <span className="text-sm text-muted">{t.item.togetherHint(company.limbs.map((l) => t.limb[l]).join(', '), company.move)}</span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  className="size-7 shrink-0 accent-accent"
                  checked={company.joined}
                  onChange={() => edit((p) => setTogether(p, item.node.id))}
                />
              </label>
            )}
            <section className="flex flex-col gap-2">
              <label className="flex min-h-11 items-center justify-between gap-3">
                <span className="flex flex-col">
                  <span className="text-[15px] font-semibold">{foot ? t.item.footSwap : t.item.match}</span>
                  <span className="text-sm text-muted">{foot ? t.item.footSwapHint : t.item.matchHint}</span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  className="size-7 shrink-0 accent-accent"
                  checked={item.node.match !== undefined}
                  onChange={(e) => edit((p) => setMatched(p, item.node.id, e.target.checked))}
                />
              </label>
              {item.node.match !== undefined && (
                <Stepper
                  label={foot ? t.item.footSwapMove : t.item.matchMove}
                  value={item.node.match}
                  min={item.node.move + 1}
                  max={maxMove(true)}
                  decreaseLabel={t.item.decrease}
                  increaseLabel={t.item.increase}
                  onPressStart={beginBatch}
                  onPressEnd={endBatch}
                  onChange={(match) => edit((p) => (auto ? moveMatch(p, item.node.id, match) : updateNode(p, item.node.id, { match })))}
                />
              )}
            </section>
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
            onPressStart={beginBatch}
            onPressEnd={endBatch}
            onChange={(move) => edit((p) => updateMarker(p, item.marker.id, { move }))}
          />
        )}
        {item.type === 'marker' && item.marker.kind === 'fall' && <p className="-mt-3 text-sm text-muted">{t.item.highPointHint}</p>}

        <label className="flex flex-col gap-1">
          <span className="flex justify-between text-[13px] font-semibold text-muted">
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
            className="rounded-xl border border-line bg-paper px-3 py-2 font-serif text-[17px] leading-relaxed text-fg/85 italic placeholder:font-sans placeholder:not-italic placeholder:text-muted/70"
            onFocus={beginBatch}
            onBlur={endBatch}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>
    </BottomSheet>
  );
}

