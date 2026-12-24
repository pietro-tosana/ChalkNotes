// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { navigate } from '../../app/router';
import { projects } from '../../db/projects';
import { dateLocale, t } from '../../i18n';
import { activeBeta, NOTE_MAX } from '../../model/edit';
import { attemptMove, dayKey, DAY_NOTE_MAX, deleteAttempt, fallAtMove, logStats, moveDay, moveAttempt, setDayNote, updateAttempt } from '../../model/log';
import { projectStatus } from '../../model/overview';
import { lastMove } from '../../model/sequence';
import type { Attempt, AttemptResult, Project, Session } from '../../model/types';
import { Button, IconButton } from '../../ui/Button';
import { BackIcon, CalendarIcon, ChevronDownIcon, PencilIcon, PinIcon, TrashIcon, WallIcon } from '../../ui/icons';
import { DayBadge } from '../../ui/DayBadge';
import { DayField } from '../../ui/DayField';
import { Segmented } from '../../ui/Segmented';
import { Stepper } from '../../ui/Stepper';
import { nameReason, ReasonPicker } from '../editor/diary/ReasonPicker';
import { attemptText, timeLabel } from '../editor/diary/summary';
import { ProjectPicture } from '../library/Cover';
import { GradeChip } from '../library/ProjectCard';
import { VoiceNotes, type SaveEdit } from '../voice/VoiceNotes';
import { Tour } from '../tour/Tour';
import { DaySheet } from './DaySheet';

/** Applies a pure edit to the stored project; resolves false when the save failed (the alert shows). */
type Edit = SaveEdit;

const longDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
const shortDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
};

/**
 * The project's diary: the route at a glance (picture, grade,
 * tags, high point, crux) and one page per climbing day, newest first, with the
 * day's note and its attempts. Logging attempts happens on the wall (editor).
 */
export function JournalScreen({ projectId }: { projectId: string }) {
  const project = useLiveQuery(() => projects.get(projectId).then((p) => p ?? null), [projectId]);
  const [failed, setFailed] = useState(false);

  const edit: Edit = (fn) =>
    projects.mutate(projectId, fn).then(
      () => {
        setFailed(false);
        return true;
      },
      (err: unknown) => {
        console.error('Diary save failed', err);
        setFailed(true);
        return false;
      },
    );

  return (
    <div className="flex h-full flex-col">
      <header className="pt-safe flex items-center gap-1 border-b border-line bg-panel pr-3 pb-1 pl-1">
        <IconButton label={t.journal.back} onClick={() => navigate.back()}>
          <BackIcon />
        </IconButton>
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold">
          {t.journal.title}
          {project && <span className="font-normal text-muted"> · {project.meta.name}</span>}
        </h1>
        {project && (
          <button
            type="button"
            onClick={() => navigate.editor(project.id)}
            className="flex min-h-11 items-center gap-1.5 rounded-full px-1 text-[15px] font-semibold text-accent"
          >
            <span className="flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5">
              <WallIcon className="size-4" />
              {t.journal.wall}
            </span>
          </button>
        )}
      </header>

      {failed && (
        <p role="alert" className="bg-danger px-4 py-2 text-sm font-semibold text-on-accent">
          {t.editor.saveError}
        </p>
      )}

      <main className="min-h-0 flex-1 overflow-y-auto">
        {project === null && <p className="p-6 text-center text-muted">{t.journal.notFound}</p>}
        {project && <Journal project={project} edit={edit} />}
      </main>
      <Tour name="journal" ready={!!project} />
    </div>
  );
}

function Journal({ project: p, edit }: { project: Project; edit: Edit }) {
  const today = dayKey(new Date());
  const pages = [...p.sessions].reverse();
  const todaySession = p.sessions.find((s) => s.day === today);
  const older = pages.filter((s) => s.day !== today);
  // The day whose date is being changed, and where it went (to show it there).
  const [dating, setDating] = useState<string | null>(null);
  const [movedTo, setMovedTo] = useState<string | null>(null);
  useEffect(() => {
    if (!movedTo) return;
    document.getElementById(`day-${movedTo}`)?.scrollIntoView({ block: 'nearest' });
    setMovedTo(null);
  }, [p, movedTo]);
  const changeDate = (day: string) => {
    // A note being written is saved first (tapping a button does not leave the field on iOS).
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setDating(day);
  };

  return (
    <div className="flex flex-col gap-5 px-4 pt-4 pb-8">
      <Overview project={p} />

      <Button variant="primary" block data-tour="journal-log" onClick={() => navigate.editor(p.id, { log: true })}>
        <PencilIcon />
        {t.journal.log}
      </Button>

      <section aria-label={t.journal.pages} data-tour="journal-pages">
        <h2 className="mb-2 px-1 text-[13px] font-semibold text-muted">{t.journal.pages}</h2>
        <ol className="flex flex-col gap-4">
          <Page day={today} title={t.journal.today} project={p} session={todaySession} edit={edit} onDate={changeDate} isToday />
          {older.map((s) => (
            <Page key={s.id} day={s.day} title={longDate(s.day)} project={p} session={s} edit={edit} onDate={changeDate} />
          ))}
        </ol>
        {older.length === 0 && !todaySession && <p className="mt-3 px-1 text-[14px] text-muted">{t.journal.empty}</p>}
      </section>
      {dating && (
        <DaySheet
          project={p}
          day={dating}
          onClose={() => setDating(null)}
          onMove={(to) => {
            setDating(null);
            void edit((now) => moveDay(now, dating, to)).then((ok) => ok && setMovedTo(to));
          }}
        />
      )}
    </div>
  );
}

/** The route at a glance: picture of the beta, grade, tags, status, high point and numbers. */
function Overview({ project: p }: { project: Project }) {
  const stats = logStats(p);
  const beta = activeBeta(p);
  const last = lastMove(beta);
  const sent = projectStatus(p) === 'sent';
  const picture = useSnapshot(p, !p.meta.cover);
  const high = stats.highPoint ? Math.min(stats.highPoint, last || stats.highPoint) : 0;
  const daysWithAttempts = p.sessions.filter((s) => s.attempts.length > 0).length;

  return (
    <section aria-label={t.journal.overview} className="card p-4" data-tour="journal-overview">
      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => navigate.editor(p.id)}
          aria-label={t.journal.openWall}
          className="h-32 w-24 shrink-0 overflow-hidden rounded-xl"
        >
          {p.meta.cover ? (
            <ProjectPicture project={p} className="size-full rounded-xl!" size="lg" />
          ) : (
            <span className="block size-full overflow-hidden rounded-xl border border-line bg-paper">
              {picture && <img src={picture} alt="" className="size-full object-cover" data-testid="journal-picture" />}
            </span>
          )}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <h2 className="truncate font-serif text-[26px] leading-tight font-semibold">{p.meta.name}</h2>
            <GradeChip grade={p.meta.grade} />
          </div>
          <p className="text-[14px] text-muted">
            {[t.style[p.meta.style], last > 0 && t.journal.moves(last)].filter(Boolean).join(' · ')}
          </p>
          {(p.meta.area || p.meta.crag) && (
            <p className="flex min-w-0 items-center gap-1 text-[14px] text-fg">
              <PinIcon className="size-4 shrink-0 text-rust" />
              <span className="truncate">{[p.meta.area, p.meta.crag, p.meta.sector].filter(Boolean).join(' · ')}</span>
            </p>
          )}
          <p
            className={`mt-auto self-start rounded-full px-2.5 py-1 text-[12px] font-semibold ${sent ? 'bg-accent-soft text-accent' : 'bg-rust-soft text-rust'}`}
            data-testid="journal-status"
          >
            {sent && stats.firstSendDay ? t.journal.sentOn(shortDate(stats.firstSendDay)) : t.journal.status.open}
          </p>
        </div>
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[13px] font-semibold text-muted">{t.journal.progress}</span>
          <span className="text-[14px] font-semibold" data-testid="journal-progress">
            {high ? (last ? t.journal.progressOf(high, last) : t.log.moveN(high)) : t.journal.noProgress}
          </span>
        </div>
        <MoveLine last={last} high={sent ? last : high} />
      </div>

      <div className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
        <Figure label={t.log.attempts} value={stats.attempts} />
        <Figure label={t.journal.days} value={daysWithAttempts} />
        <Figure label={t.log.crux} value={stats.crux ? stats.crux.move : '—'} rust={!!stats.crux} />
      </div>
      {stats.reasons.length > 0 && (
        <p className="pt-2 text-[14px]">
          <span className="font-semibold">{t.log.reasonsLine}: </span>
          {stats.reasons.map((r) => `${'own' in r ? r.own : t.log.reasons[r.reason]} ${r.count}`).join(' · ')}
        </p>
      )}
    </section>
  );
}

/** One day of the diary: its note (always editable for today) and its attempts. */
function Page({
  day,
  title,
  project,
  session,
  edit,
  onDate,
  isToday,
}: {
  day: string;
  title: string;
  project: Project;
  session?: Session;
  edit: Edit;
  /** Asks to change the date of this day. */
  onDate: (day: string) => void;
  isToday?: boolean;
}) {
  const [writing, setWriting] = useState(false);
  const attempts = session?.attempts ?? [];
  const sends = attempts.some((a) => a.result === 'send');
  const heading = (
    <>
      <DayBadge day={day} accent={isToday} />
      <span className="min-w-0 flex-1 text-[16px] leading-tight font-semibold">
        <span className="block first-letter:uppercase">{title}</span>
        {attempts.length > 0 && (
          <span className="block text-[13px] font-normal text-muted">
            {t.log.count(attempts.length)}
            {sends && <span className="font-semibold text-accent"> · ✓</span>}
          </span>
        )}
      </span>
    </>
  );

  return (
    <li id={`day-${day}`} className="card scroll-mt-3 p-3.5" data-testid={isToday ? 'journal-today' : 'journal-day'}>
      <h3>
        {session ? (
          <button type="button" onClick={() => onDate(day)} className="relative flex min-h-11 w-full items-center gap-3 rounded-xl text-left active:bg-panel-2">
            {heading}
            <CalendarIcon className="mr-1 size-5 shrink-0 text-accent" />
            <span className="sr-only">{t.journal.changeDate}</span>
          </button>
        ) : (
          <span className="flex min-h-11 items-center gap-3">{heading}</span>
        )}
      </h3>

      {isToday || writing ? (
        <DayNote
          day={day}
          note={session?.note ?? ''}
          edit={edit}
          autoFocus={writing}
          onDone={() => setWriting(false)}
        />
      ) : session?.note ? (
        <button type="button" onClick={() => setWriting(true)} className="mt-1 block w-full text-left">
          <p className="px-1 font-serif text-[17px] leading-relaxed whitespace-pre-line text-fg/85 italic">{session.note}</p>
        </button>
      ) : (
        <button type="button" onClick={() => setWriting(true)} className="mt-1 flex min-h-11 items-center gap-1.5 px-1 text-[14px] font-semibold text-accent">
          <PencilIcon className="size-4" />
          {t.journal.editNote}
        </button>
      )}

      <VoiceNotes day={day} notes={session?.voiceNotes ?? []} save={edit} />

      {attempts.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1.5">
          {attempts.map((a, i) => (
            <AttemptRow key={a.id} project={project} attempt={a} day={day} n={i + 1} edit={edit} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** A diary note, saved while typing (debounced) and when leaving the field. */
function DayNote({
  day,
  note,
  edit,
  autoFocus,
  onDone,
}: {
  day: string;
  note: string;
  edit: Edit;
  autoFocus?: boolean;
  onDone: () => void;
}) {
  // What is being typed; null shows the stored note, which another day moved here can change.
  const [draft, setDraft] = useState<string | null>(null);
  const focused = useRef(false);
  const pending = useRef<number | null>(null);
  const latest = useRef(note);
  useEffect(() => {
    if (!focused.current && pending.current === null) setDraft(null);
  }, [note]);

  const save = () => {
    if (pending.current !== null) window.clearTimeout(pending.current);
    pending.current = null;
    const value = latest.current;
    void edit((p) => setDayNote(p, day, value));
  };

  useEffect(
    () => () => {
      if (pending.current !== null) save();
    },
    // Flush once on unmount.
    [],
  );

  return (
    <textarea
      aria-label={t.journal.dayNote}
      rows={3}
      maxLength={DAY_NOTE_MAX}
      value={draft ?? note}
      autoFocus={autoFocus}
      placeholder={t.journal.todayPrompt}
      className="mt-2.5 block w-full resize-none rounded-xl border border-line bg-paper px-3 py-2 font-serif text-[17px] leading-relaxed text-fg/85 italic [field-sizing:content] placeholder:font-sans placeholder:text-[15px] placeholder:not-italic placeholder:text-muted focus:border-accent focus:outline-none"
      onChange={(e) => {
        setDraft(e.target.value);
        latest.current = e.target.value;
        if (pending.current !== null) window.clearTimeout(pending.current);
        pending.current = window.setTimeout(save, 600);
      }}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        if (pending.current !== null) save();
        onDone();
      }}
    />
  );
}

function AttemptRow({
  project,
  attempt: a,
  day,
  n,
  edit,
}: {
  project: Project;
  attempt: Attempt;
  /** The day of the page it is on: changing it moves the attempt to that day's page. */
  day: string;
  n: number;
  edit: Edit;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(a.note ?? '');
  const fall = a.result === 'fall';
  // A send has no hold and no reasons: a wrong tap on it can be taken back while the row is there.
  const lastFall = useRef<Attempt | null>(null);
  const setResult = (result: AttemptResult) => {
    if (result === a.result) return;
    if (fall) lastFall.current = a;
    const { fellAtNodeId, fellAtMove, reasons, ownReasons } = lastFall.current ?? {};
    void edit((p) => updateAttempt(p, a.id, result === 'send' ? { result } : { result, fellAtNodeId, fellAtMove, reasons, ownReasons }));
  };
  return (
    <li className={`rounded-xl border bg-page ${open ? 'border-accent' : 'border-line'}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2.5 px-3 py-1.5 text-left"
      >
        <span className={`size-2.5 shrink-0 rounded-full ${fall ? 'bg-rust' : 'bg-accent'}`} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">
            {t.log.attempt(n)} · {timeLabel(a.at)}
          </span>
          <span className={`block text-[15px] leading-tight font-semibold first-letter:uppercase ${fall ? 'text-fg' : 'text-accent'}`}>
            {attemptText(project, a)}
          </span>
          {a.note && !open && <span className="block text-[13px] text-muted">{a.note}</span>}
        </span>
        {open ? <ChevronDownIcon className="size-4 shrink-0 rotate-180 text-muted" /> : <PencilIcon className="size-4 shrink-0 text-accent" />}
      </button>
      {open && (
        <div className="flex flex-col gap-3 px-3 pb-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{t.journal.attemptDay}</span>
            <DayField
              label={t.journal.attemptDay}
              value={day}
              todayLabel={t.journal.today}
              onChange={(d) => void edit((p) => moveAttempt(p, a.id, d))}
            />
          </div>
          <Segmented<AttemptResult>
            label={t.journal.result}
            value={a.result}
            options={[
              { value: 'fall', label: t.log.fall },
              { value: 'send', label: t.log.send[project.meta.style] },
            ]}
            onChange={setResult}
          />
          {fall && <AttemptMove project={project} attempt={a} edit={edit} />}
          {fall && <AttemptReasons project={project} attempt={a} edit={edit} />}
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{t.log.note}</span>
            <textarea
              rows={2}
              maxLength={NOTE_MAX}
              value={note}
              placeholder={t.log.notePlaceholder}
              className="rounded-xl border border-line bg-paper p-2.5 text-fg placeholder:text-muted"
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => void edit((p) => updateAttempt(p, a.id, { note }))}
            />
          </label>
          <Button variant="danger" onClick={() => void edit((p) => deleteAttempt(p, a.id))}>
            <TrashIcon />
            {t.log.deleteAttempt}
          </Button>
        </div>
      )}
    </li>
  );
}

/** The move of a fall. Kept here while it is stepped: quick taps run ahead of the saved project. */
function AttemptMove({ project, attempt: a, edit }: { project: Project; attempt: Attempt; edit: Edit }) {
  const beta = project.betas.find((b) => b.id === a.betaId);
  const [move, setMove] = useState(attemptMove(beta, a) ?? 0);
  const last = Math.max(beta ? lastMove(beta) : 0, move);
  if (last === 0) return null;
  return (
    <Stepper
      label={t.log.move}
      value={move}
      min={0}
      max={last}
      minText={t.item.moveNone}
      decreaseLabel={t.item.decrease}
      increaseLabel={t.item.increase}
      onChange={(m) => {
        const next = Math.min(m, last);
        setMove(next);
        void edit((p) => updateAttempt(p, a.id, fallAtMove(p.betas.find((b) => b.id === a.betaId), next)));
      }}
    />
  );
}

/** The reasons of a fall, each tap saved. A reason typed but not added is saved when the row closes. */
function AttemptReasons({ project, attempt: a, edit }: { project: Project; attempt: Attempt; edit: Edit }) {
  const [text, setText] = useState('');
  const latest = useRef(text);
  latest.current = text;
  const { id } = a;
  useEffect(
    () => () => {
      const typed = latest.current;
      if (typed.trim()) void edit((p) => updateAttempt(p, id, (now) => nameReason(now, typed)));
    },
    // Flush once on unmount.
    [],
  );
  return (
    <ReasonPicker
      project={project}
      value={a}
      onChange={(fn) => void edit((p) => updateAttempt(p, id, fn))}
      text={text}
      onText={setText}
    />
  );
}

/** A picture of the whole wall with the beta, redrawn only when the drawing changes. */
function useSnapshot(p: Project, wanted: boolean): string | undefined {
  const [url, setUrl] = useState<string>();
  const drawing = useMemo(() => JSON.stringify([p.background, activeBeta(p)]), [p]);
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    let made: string | undefined;
    void (async () => {
      try {
        const { renderSnapshot } = await import('../io/snapshot');
        const blob = await renderSnapshot(p, { layoutWidth: 240, outputWidth: 360, line: true, mime: 'image/jpeg', quality: 0.85 });
        if (cancelled) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      } catch (err) {
        console.error('Diary picture failed', err);
      }
    })();
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
    // Only the drawing matters: notes and attempts do not change the picture.
  }, [drawing, wanted]);
  return url;
}

/**
 * The route as a line of numbered stations, like a topo: the moves reached are filled
 * and joined in rust, the rest stays pale. Long routes fall back to a plain bar.
 */
function MoveLine({ last, high }: { last: number; high: number | undefined }) {
  const reached = high ?? 0;
  if (last < 2) return null;
  if (last > 12) {
    return (
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-panel-2" aria-hidden>
        <div className="h-full rounded-full bg-rust" style={{ width: `${Math.round((reached / last) * 100)}%` }} />
      </div>
    );
  }
  const pct = (i: number) => (i / (last - 1)) * 100;
  return (
    <div className="relative mx-3.5 mt-3 h-7" aria-hidden>
      <div className="absolute inset-x-0 top-1/2 -mt-px h-0.5 bg-line" />
      {reached > 1 && (
        <div className="absolute top-1/2 left-0 -mt-[1.5px] h-[3px] bg-rust" style={{ width: `${pct(reached - 1)}%` }} />
      )}
      {Array.from({ length: last }, (_, i) => (
        <span
          key={i}
          className={`absolute top-0 flex size-7 -translate-x-1/2 items-center justify-center rounded-full border text-[13px] font-semibold ${
            i < reached ? 'border-rust bg-rust text-white' : 'border-line bg-panel text-muted'
          }`}
          style={{ left: `${pct(i)}%` }}
        >
          {i + 1}
        </span>
      ))}
    </div>
  );
}

/** One figure of the overview: a serif number over a small label. */
function Figure({ label, value, rust }: { label: string; value: number | string; rust?: boolean }) {
  return (
    <div className="px-1">
      <div className={`font-serif text-[24px] leading-none font-semibold ${rust ? 'text-rust' : 'text-fg'}`}>{value}</div>
      <div className="mt-1 text-[12px] text-muted">{label}</div>
    </div>
  );
}
