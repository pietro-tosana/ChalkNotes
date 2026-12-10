import { useState, type FormEvent } from 'react';
import { t } from '../../i18n/it';
import type { ClimbStyle, ProjectMeta } from '../../model/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { TrashIcon } from '../../ui/icons';

const STYLES: ClimbStyle[] = ['boulder', 'lead', 'multipitch'];

interface Props {
  open: boolean;
  /** Present when editing an existing project. */
  initial?: ProjectMeta;
  /** Earlier values, offered as suggestions (typing on a phone at the crag is slow). */
  knownCrags: string[];
  knownSectors: string[];
  onSubmit: (meta: ProjectMeta) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}

export function ProjectForm(props: Props) {
  // Remount the form content every time the sheet opens, so it starts from `initial`.
  if (!props.open) return null;
  return <ProjectFormSheet {...props} />;
}

function ProjectFormSheet({ initial, knownCrags, knownSectors, onSubmit, onDelete, onClose }: Props) {
  const editing = initial !== undefined;
  const [name, setName] = useState(initial?.name ?? '');
  const [grade, setGrade] = useState(initial?.grade ?? '');
  const [style, setStyle] = useState<ClimbStyle>(initial?.style ?? 'boulder');
  const [crag, setCrag] = useState(initial?.crag ?? '');
  const [sector, setSector] = useState(initial?.sector ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) {
      setError(t.form.nameRequired);
      return;
    }
    setBusy(true);
    try {
      await onSubmit({ name, grade, style, crag, sector });
    } catch (err) {
      console.error(err);
      setError(t.errors.generic);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    await onDelete?.();
  };

  return (
    <BottomSheet
      open
      title={editing ? t.form.editTitle : t.form.newTitle}
      onClose={onClose}
      footer={
        <Button variant="primary" block disabled={busy} onClick={() => void submit()}>
          {editing ? t.form.save : t.form.create}
        </Button>
      }
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
        <Field label={t.form.name}>
          <input
            className={inputCls}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(undefined);
            }}
            placeholder={t.form.namePlaceholder}
            autoFocus={!editing}
            enterKeyHint="next"
            autoComplete="off"
            aria-invalid={error ? true : undefined}
          />
          {error && <p className="mt-1 text-sm font-semibold text-danger">{error}</p>}
        </Field>

        <fieldset>
          <legend className={labelCls}>{t.form.style}</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t.form.style}>
            {STYLES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={style === s}
                onClick={() => setStyle(s)}
                className={`min-h-12 rounded-xl border-2 px-2 text-base font-semibold ${
                  style === s ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-panel-2 text-chalk'
                }`}
              >
                {t.style[s]}
              </button>
            ))}
          </div>
        </fieldset>

        <Field label={t.form.grade}>
          <input
            className={inputCls}
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            placeholder={t.form.gradePlaceholder}
            autoCapitalize="off"
            autoComplete="off"
            enterKeyHint="next"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t.form.crag}>
            <input
              className={inputCls}
              value={crag}
              onChange={(e) => setCrag(e.target.value)}
              placeholder={t.form.cragPlaceholder}
              list="known-crags"
              autoComplete="off"
              enterKeyHint="next"
            />
          </Field>
          <Field label={t.form.sector}>
            <input
              className={inputCls}
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              placeholder={t.form.sectorPlaceholder}
              list="known-sectors"
              autoComplete="off"
              enterKeyHint="done"
            />
          </Field>
        </div>
        <datalist id="known-crags">
          {knownCrags.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <datalist id="known-sectors">
          {knownSectors.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        {/* Hidden submit so the keyboard "Go" key submits the form. */}
        <button type="submit" hidden />

        {editing && onDelete && (
          <Button variant={confirmDelete ? 'danger' : 'ghost'} block disabled={busy} onClick={() => void remove()} className="mt-2">
            <TrashIcon />
            {confirmDelete ? t.form.confirmDelete : t.form.delete}
          </Button>
        )}
      </form>
    </BottomSheet>
  );
}

const labelCls = 'mb-1.5 block text-sm font-semibold text-muted';
const inputCls =
  'block min-h-12 w-full rounded-xl border-2 border-line bg-ink px-3 text-chalk placeholder:text-muted/60 focus:border-accent focus:outline-none';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}
