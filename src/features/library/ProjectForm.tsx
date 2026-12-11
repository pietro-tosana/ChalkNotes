import { useState, type FormEvent } from 'react';
import { t } from '../../i18n/it';
import { fitsScale, gradesFor } from '../../model/grades';
import type { ClimbStyle, ProjectMeta } from '../../model/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { ChevronDownIcon } from '../../ui/icons';
import { canonicalTag, TagField } from '../../ui/TagField';

const STYLES: ClimbStyle[] = ['boulder', 'lead'];

interface Props {
  open: boolean;
  /** Present when editing an existing project. */
  initial?: ProjectMeta;
  /** Tags already used, offered as chips (typing on a phone at the crag is slow). */
  knownAreas: string[];
  knownCrags: string[];
  onSubmit: (meta: ProjectMeta) => Promise<void>;
  onClose: () => void;
}

export function ProjectForm(props: Props) {
  // Remount the form content every time the sheet opens, so it starts from `initial`.
  if (!props.open) return null;
  return <ProjectFormSheet {...props} />;
}

function ProjectFormSheet({ initial, knownAreas, knownCrags, onSubmit, onClose }: Props) {
  const editing = initial !== undefined;
  const [name, setName] = useState(initial?.name ?? '');
  const [grade, setGrade] = useState(initial?.grade ?? '');
  const [style, setStyle] = useState<ClimbStyle>(initial?.style ?? 'boulder');
  const [area, setArea] = useState(initial?.area ?? '');
  const [crag, setCrag] = useState(initial?.crag ?? '');
  const [sector, setSector] = useState(initial?.sector ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  // A grade typed by hand before the picker existed stays selectable until changed.
  const scale = gradesFor(style);
  const legacy = grade && !scale.includes(grade) && grade === initial?.grade && style === initial.style ? grade : null;

  const changeStyle = (next: ClimbStyle) => {
    setStyle(next);
    // 7b+ means nothing on the Fontainebleau scale: start again.
    if (!fitsScale(grade, next)) setGrade('');
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) {
      setError(t.form.nameRequired);
      return;
    }
    setBusy(true);
    try {
      await onSubmit({
        name,
        grade,
        style,
        area: canonicalTag(area, knownAreas),
        crag: canonicalTag(crag, knownCrags),
        sector,
      });
    } catch (err) {
      console.error(err);
      setError(t.errors.generic);
      setBusy(false);
    }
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

        <div className="grid grid-cols-[3fr_2fr] gap-3">
          <fieldset>
            <legend className={labelCls}>{t.form.style}</legend>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t.form.style}>
              {STYLES.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={style === s}
                  onClick={() => changeStyle(s)}
                  className={`min-h-11 rounded-xl border-2 px-1 text-[15px] font-semibold ${
                    style === s ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-panel-2 text-chalk'
                  }`}
                >
                  {t.style[s]}
                </button>
              ))}
            </div>
          </fieldset>

          <Field label={t.form.grade}>
            {/* Native select: iOS shows its wheel picker. */}
            <span className="relative block">
              <select className={`${inputCls} appearance-none pr-8 font-semibold`} value={grade} onChange={(e) => setGrade(e.target.value)}>
                <option value="">{t.form.noGrade}</option>
                {legacy && <option value={legacy}>{legacy}</option>}
                {scale.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted" />
            </span>
          </Field>
        </div>
        <p className="-mt-3 text-xs text-muted">{style === 'boulder' ? t.form.scaleFont : t.form.scaleFrench}</p>

        <TagField label={t.form.area} value={area} onChange={setArea} known={knownAreas} placeholder={t.form.areaPlaceholder} />
        <TagField label={t.form.crag} value={crag} onChange={setCrag} known={knownCrags} placeholder={t.form.cragPlaceholder} />

        <Field label={t.form.sector}>
          <input
            className={inputCls}
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            placeholder={t.form.sectorPlaceholder}
            autoComplete="off"
            enterKeyHint="done"
          />
        </Field>

        {/* Hidden submit so the keyboard "Go" key submits the form. */}
        <button type="submit" hidden />
      </form>
    </BottomSheet>
  );
}

const labelCls = 'mb-1.5 block text-sm font-semibold text-muted';
const inputCls =
  'block min-h-11 w-full rounded-xl border-2 border-line bg-ink px-3 text-chalk placeholder:text-muted/60 focus:border-accent focus:outline-none';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}
