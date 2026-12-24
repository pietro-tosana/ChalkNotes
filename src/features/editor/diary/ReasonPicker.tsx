// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react';
import { projects } from '../../../db/projects';
import { t } from '../../../i18n';
import {
  addOwnReason,
  FALL_REASONS,
  OWN_REASON_MAX,
  ownReasonsOf,
  sameReason,
  toggleOwnReason,
  toggleReason,
  type FallCauses,
} from '../../../model/log';
import type { Project } from '../../../model/types';
import { Button } from '../../../ui/Button';
import { CheckIcon, PlusIcon } from '../../../ui/icons';

/** Adds what the climber wrote; the name of a listed reason picks that one instead. */
export function nameReason(c: FallCauses, text: string): FallCauses {
  const listed = FALL_REASONS.find((r) => r !== 'other' && sameReason(t.log.reasons[r], text.trim()));
  if (!listed) return addOwnReason(c, text);
  const rest = (c.reasons ?? []).filter((r) => r !== 'other' && r !== listed);
  return { ...c, reasons: [...rest, listed] };
}

interface Props {
  project: Project;
  value: FallCauses;
  /** Gets a function of the current value, so quick taps never overwrite each other. */
  onChange: (fn: (c: FallCauses) => FallCauses) => void;
  /** The climber's own reason being typed: the caller keeps it, to save it even if "Add" was not tapped. */
  text: string;
  onText: (text: string) => void;
}

/**
 * Why a fall happened: every reason is a toggle, all in sight, and several can be on. The climber's
 * own reasons from any project are listed too; "Other" opens a field to write a new one.
 */
export function ReasonPicker({ project, value, onChange, text, onText }: Props) {
  // Read once when it opens, so the buttons do not change places under the finger.
  const [known, setKnown] = useState<string[]>(() => ownReasonsOf([project]));
  useEffect(() => {
    let cancelled = false;
    projects.list().then(
      (all) => {
        if (cancelled) return;
        // The project on screen may be ahead of the stored one (the autosave is debounced).
        const found = ownReasonsOf([project, ...all.projects.filter((p) => p.id !== project.id)]);
        setKnown((now) => [...found, ...now.filter((r) => !found.some((f) => sameReason(f, r)))]);
      },
      (err: unknown) => console.error('Own reasons not read', err),
    );
    return () => {
      cancelled = true;
    };
    // Once per opening.
  }, []);

  const [writing, setWriting] = useState(false);
  const picked = value.ownReasons ?? [];
  const own = [...known, ...picked.filter((r) => !known.some((k) => sameReason(k, r)))];
  const other = writing || !!value.reasons?.includes('other');

  const add = () => {
    if (!text.trim()) return;
    const next = nameReason({}, text).ownReasons ?? [];
    // It stays in the list even if it is switched off again before closing.
    setKnown((now) => [...now, ...next.filter((r) => !now.some((k) => sameReason(k, r)))]);
    onChange((c) => nameReason(c, text));
    onText('');
    setWriting(false);
  };
  const toggleOther = () => {
    setWriting(!other);
    onText('');
    onChange((c) => (!!c.reasons?.includes('other') === other ? toggleReason(c, 'other') : c));
  };

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[13px] font-semibold text-muted">{t.log.reason}</h3>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t.log.reason}>
        {FALL_REASONS.filter((r) => r !== 'other').map((r) => (
          <Reason key={r} on={!!value.reasons?.includes(r)} label={t.log.reasons[r]} onClick={() => onChange((c) => toggleReason(c, r))} />
        ))}
        {own.map((r) => (
          <Reason
            key={`own:${r}`}
            on={picked.some((k) => sameReason(k, r))}
            label={r}
            onClick={() => onChange((c) => toggleOwnReason(c, r))}
          />
        ))}
        <Reason on={other} label={t.log.reasons.other} onClick={toggleOther} adds />
      </div>
      {other && (
        <div className="flex gap-2">
          <input
            aria-label={t.log.ownReason}
            value={text}
            maxLength={OWN_REASON_MAX}
            placeholder={t.log.ownReasonPlaceholder}
            autoFocus={writing}
            autoComplete="off"
            enterKeyHint="done"
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 text-fg placeholder:text-muted focus:border-accent focus:outline-none"
            onChange={(e) => onText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              add();
            }}
          />
          <Button onClick={add} disabled={!text.trim()}>
            {t.log.addReason}
          </Button>
        </div>
      )}
    </section>
  );
}

function Reason({ on, label, onClick, adds }: { on: boolean; label: string; onClick: () => void; adds?: boolean }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onClick}
      className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-1 text-[15px] leading-tight font-semibold ${
        on ? 'border-accent bg-accent text-on-accent' : 'border-line bg-panel text-fg'
      }`}
    >
      {on ? <CheckIcon className="size-4 shrink-0" /> : adds && <PlusIcon className="size-4 shrink-0" />}
      <span className="min-w-0 break-words first-letter:uppercase">{label}</span>
    </button>
  );
}
