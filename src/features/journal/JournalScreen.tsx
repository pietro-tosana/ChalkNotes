import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { navigate } from '../../app/router';
import { projects } from '../../db/projects';
import { dateLocale, t } from '../../i18n';
import { activeBeta, NOTE_MAX } from '../../model/edit';
import { dayKey, DAY_NOTE_MAX, deleteAttempt, FALL_REASONS, logStats, setDayNote, updateAttempt } from '../../model/log';
import { projectStatus } from '../../model/overview';
import { lastMove } from '../../model/sequence';
import type { Attempt, Project, Session } from '../../model/types';
import { Button, IconButton } from '../../ui/Button';
import { BackIcon, PencilIcon, PinIcon, TrashIcon } from '../../ui/icons';
import { Stat } from '../../ui/Stat';
import { attemptText, timeLabel } from '../editor/diary/summary';
import { GradeChip } from '../library/ProjectCard';

type Edit = (fn: (p: Project) => Project) => void;

const longDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
const shortDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
};

/**
 * The project's diary, a climber's notebook: the route at a glance (picture, grade,
 * tags, high point, crux) and one page per climbing day, newest first, with the
 * day's note and its attempts. Logging attempts happens on the wall (editor).
 */
export function JournalScreen({ projectId }: { projectId: string }) {
  const project = useLiveQuery(() => projects.get(projectId).then((p) => p ?? null), [projectId]);
  const [failed, setFailed] = useState(false);

  const edit: Edit = (fn) => {
    void projects.mutate(projectId, fn).then(
      () => setFailed(false),
      (err: unknown) => {
        console.error('Diary save failed', err);
        setFailed(true);
      },
    );
  };

  return (
    <div className="flex h-full flex-col">
      <header className="pt-safe notebook flex items-center gap-1 border-b-2 border-fg bg-page pr-2 pb-1 pl-1">
        <IconButton label={t.journal.back} onClick={() => navigate.back()}>
          <BackIcon />
        </IconButton>
        <h1 className="min-w-0 flex-1 truncate font-hand text-[22px] font-bold">
          {t.journal.title}
          {project && <span className="text-muted"> · {project.meta.name}</span>}
        </h1>
        {project && (
          <Button variant="ghost" onClick={() => navigate.editor(project.id)} className="px-2.5">
            {t.journal.wall}
          </Button>
        )}
      </header>

      {failed && (
        <p role="alert" className="bg-danger px-4 py-2 text-sm font-semibold text-page">
          {t.editor.saveError}
        </p>
      )}

      <main className="min-h-0 flex-1 overflow-y-auto">
        {project === null && <p className="p-6 text-center text-muted">{t.journal.notFound}</p>}
        {project && <Journal project={project} edit={edit} />}
      </main>
    </div>
  );
}

function Journal({ project: p, edit }: { project: Project; edit: Edit }) {
  const today = dayKey(new Date());
  const pages = [...p.sessions].reverse();
  const todaySession = p.sessions.find((s) => s.day === today);
  const older = pages.filter((s) => s.day !== today);

  return (
    <div className="flex flex-col gap-6 px-4 pt-3 pb-8">
      <Overview project={p} />

      <Button variant="primary" block onClick={() => navigate.editor(p.id, { log: true })}>
        <PencilIcon />
        {t.journal.log}
      </Button>

      <section aria-label={t.journal.pages}>
        <ol className="relative ml-2 flex flex-col gap-6 border-l-2 border-dashed border-fg/60 pl-4">
          <Page day={today} title={t.journal.today} project={p} session={todaySession} edit={edit} isToday />
          {older.map((s) => (
            <Page key={s.id} day={s.day} title={longDate(s.day)} project={p} session={s} edit={edit} />
          ))}
        </ol>
        {older.length === 0 && !todaySession && <p className="mt-4 font-type text-[13px] text-muted">{t.journal.empty}</p>}
      </section>
    </div>
  );
}

/** The route at a glance: picture of the beta, grade, tags, status, high point and numbers. */
function Overview({ project: p }: { project: Project }) {
  const stats = logStats(p);
  const beta = activeBeta(p);
  const last = lastMove(beta);
  const sent = projectStatus(p) === 'sent';
  const picture = useSnapshot(p);
  const high = stats.highPoint ? Math.min(stats.highPoint, last || stats.highPoint) : 0;
  const daysWithAttempts = p.sessions.filter((s) => s.attempts.length > 0).length;

  return (
    <section aria-label={t.journal.overview}>
      <div className="flex gap-4 pt-2">
        <button
          type="button"
          onClick={() => navigate.editor(p.id)}
          aria-label={t.journal.openWall}
          className="taped h-36 w-27 shrink-0 -rotate-2 border-[1.5px] border-fg bg-paper"
        >
          {picture && <img src={picture} alt="" className="size-full object-cover" data-testid="journal-picture" />}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <h2 className="truncate font-hand text-[28px] leading-tight font-bold">{p.meta.name}</h2>
            <GradeChip grade={p.meta.grade} />
          </div>
          <p className="font-type text-[14px] text-muted">
            {[t.style[p.meta.style], last > 0 && t.journal.moves(last)].filter(Boolean).join(' · ')}
          </p>
          {(p.meta.area || p.meta.crag) && (
            <p className="flex min-w-0 items-center gap-1 font-type text-[14px] text-fg">
              <PinIcon className="size-4 shrink-0 text-crayon" />
              <span className="truncate">{[p.meta.area, p.meta.crag, p.meta.sector].filter(Boolean).join(' · ')}</span>
            </p>
          )}
          <p
            className={`stamp mt-auto self-start text-[12px] leading-5 ${sent ? 'text-limb-l' : 'text-crayon'}`}
            data-testid="journal-status"
          >
            {sent && stats.firstSendDay ? t.journal.sentOn(shortDate(stats.firstSendDay)) : t.journal.status.open}
          </p>
        </div>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-2 border-b-2 border-fg pb-1">
          <span className="font-label text-[13px] font-medium tracking-[0.16em] uppercase">{t.journal.progress}</span>
          <span className="font-type text-[14px] font-bold" data-testid="journal-progress">
            {high ? (last ? t.journal.progressOf(high, last) : t.log.moveN(high)) : t.journal.noProgress}
          </span>
        </div>
        <MoveLine last={last} high={sent ? last : high} />
      </div>

      <div className="mt-3 grid grid-cols-3 border-y-[1.5px] border-fg py-1.5">
        <Stat label={t.log.attempts} value={stats.attempts} />
        <Stat label={t.journal.days} value={daysWithAttempts} />
        <Stat label={t.log.crux} value={stats.crux ? stats.crux.move : '—'} />
      </div>
      {stats.reasons.length > 0 && (
        <p className="pt-2 font-type text-[14px]">
          <span className="font-bold">{t.log.reasonsLine}: </span>
          {stats.reasons.map((r) => `${t.log.reasons[r.reason]} ${r.count}`).join(' · ')}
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
  isToday,
}: {
  day: string;
  title: string;
  project: Project;
  session?: Session;
  edit: Edit;
  isToday?: boolean;
}) {
  const [writing, setWriting] = useState(false);
  const attempts = session?.attempts ?? [];
  const sends = attempts.some((a) => a.result === 'send');

  return (
    <li className="relative" data-testid={isToday ? 'journal-today' : 'journal-day'}>
      <span
        className={`absolute top-1.5 -left-[23px] size-3 rounded-full border-2 border-page ${sends ? 'bg-accent' : attempts.length ? 'bg-fg' : 'bg-line'}`}
        aria-hidden
      />
      <h3 className="font-hand text-[20px] leading-tight font-bold first-letter:uppercase">
        {title}
        {attempts.length > 0 && <span className="font-type text-[14px] font-normal text-muted"> · {t.log.count(attempts.length)}</span>}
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
          <p className="ruled px-1 font-note text-[24px] leading-[30px] whitespace-pre-line text-limb-l">{session.note}</p>
        </button>
      ) : (
        <button type="button" onClick={() => setWriting(true)} className="flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-muted">
          <PencilIcon className="size-4" />
          {t.journal.editNote}
        </button>
      )}

      {attempts.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1.5">
          {attempts.map((a, i) => (
            <AttemptRow key={a.id} project={project} attempt={a} n={i + 1} edit={edit} />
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
  const [text, setText] = useState(note);
  const pending = useRef<number | null>(null);
  const latest = useRef(text);

  const save = () => {
    if (pending.current !== null) window.clearTimeout(pending.current);
    pending.current = null;
    const value = latest.current;
    edit((p) => setDayNote(p, day, value));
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
      value={text}
      autoFocus={autoFocus}
      placeholder={t.journal.todayPrompt}
      className="ruled mt-1.5 block w-full resize-none border-0 bg-transparent px-1 font-note text-[24px] leading-[30px] text-limb-l [field-sizing:content] placeholder:font-type placeholder:text-sm placeholder:text-muted focus:outline-none"
      onChange={(e) => {
        setText(e.target.value);
        latest.current = e.target.value;
        if (pending.current !== null) window.clearTimeout(pending.current);
        pending.current = window.setTimeout(save, 600);
      }}
      onBlur={() => {
        save();
        onDone();
      }}
    />
  );
}

function AttemptRow({ project, attempt: a, n, edit }: { project: Project; attempt: Attempt; n: number; edit: Edit }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(a.note ?? '');
  const fall = a.result === 'fall';
  return (
    <li className={`border-[1.5px] bg-panel ${open ? 'border-fg' : 'border-fg/40'}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2.5 px-3 py-1.5 text-left"
      >
        <span className={`size-2.5 shrink-0 ${fall ? 'rotate-45 bg-crayon' : 'rounded-full bg-limb-l'}`} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-type text-xs text-muted">
            {t.log.attempt(n)} · {timeLabel(a.at)}
          </span>
          <span className={`block font-hand text-[17px] leading-tight font-bold first-letter:uppercase ${fall ? 'text-fg' : 'text-limb-l'}`}>
            {attemptText(project, a)}
          </span>
          {a.note && !open && <span className="block text-[13px] text-muted">{a.note}</span>}
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 px-3 pb-3">
          {fall && (
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t.log.reason}>
              {FALL_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={a.reason === r}
                  onClick={() => edit((p) => updateAttempt(p, a.id, { reason: a.reason === r ? undefined : r }))}
                  className={`min-h-11 rounded-xl border-2 px-1 text-sm font-semibold ${
                    a.reason === r ? 'border-accent bg-accent text-on-accent' : 'border-fg bg-panel text-fg'
                  }`}
                >
                  {t.log.reasons[r]}
                </button>
              ))}
            </div>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{t.log.note}</span>
            <textarea
              rows={2}
              maxLength={NOTE_MAX}
              value={note}
              placeholder={t.log.notePlaceholder}
              className="rounded-xl border-[1.5px] border-fg bg-paper p-2.5 text-fg placeholder:text-muted"
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => edit((p) => updateAttempt(p, a.id, { note }))}
            />
          </label>
          <Button variant="danger" onClick={() => edit((p) => deleteAttempt(p, a.id))}>
            <TrashIcon />
            {t.log.deleteAttempt}
          </Button>
        </div>
      )}
    </li>
  );
}

/** A picture of the whole wall with the beta, redrawn only when the drawing changes. */
function useSnapshot(p: Project): string | undefined {
  const [url, setUrl] = useState<string>();
  const drawing = useMemo(() => JSON.stringify([p.background, activeBeta(p)]), [p]);
  useEffect(() => {
    let cancelled = false;
    let made: string | undefined;
    void (async () => {
      try {
        const { renderSnapshot } = await import('../io/snapshot');
        const blob = await renderSnapshot(p, { layoutWidth: 240, outputWidth: 360, mime: 'image/jpeg', quality: 0.85 });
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
  }, [drawing]);
  return url;
}

/**
 * The route as a line of numbered stations, like a topo: the moves reached are filled ink
 * and joined in pencil red, the rest is dashed. Long routes fall back to a plain bar.
 */
function MoveLine({ last, high }: { last: number; high: number | undefined }) {
  const reached = high ?? 0;
  if (last < 2) return null;
  if (last > 12) {
    return (
      <div className="mt-2.5 h-2.5 border-[1.5px] border-fg bg-paper" aria-hidden>
        <div className="h-full bg-crayon" style={{ width: `${Math.round((reached / last) * 100)}%` }} />
      </div>
    );
  }
  const pct = (i: number) => (i / (last - 1)) * 100;
  return (
    <div className="relative mx-3.5 mt-3 h-7" aria-hidden>
      <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-fg" />
      {reached > 1 && (
        <div className="absolute top-1/2 left-0 -mt-[1.5px] border-t-4 border-crayon" style={{ width: `${pct(reached - 1)}%` }} />
      )}
      {Array.from({ length: last }, (_, i) => (
        <span
          key={i}
          className={`absolute top-0 flex size-7 -translate-x-1/2 items-center justify-center rounded-full border-2 border-fg font-label text-[13px] font-semibold ${
            i < reached ? 'bg-fg text-on-accent' : 'bg-paper text-fg'
          }`}
          style={{ left: `${pct(i)}%` }}
        >
          {i + 1}
        </span>
      ))}
    </div>
  );
}
