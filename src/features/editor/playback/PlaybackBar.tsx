// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo } from 'react';
import { activeBeta } from '../../../model/edit';
import { playbackSteps, SPEEDS, stepDuration, stepNotes } from '../../../model/playback';
import { lastMove } from '../../../model/sequence';
import type { Project } from '../../../model/types';
import { t } from '../../../i18n';
import { useUi } from '../../../store/uiStore';
import { IconButton } from '../../../ui/Button';
import { CloseIcon, NextIcon, PauseIcon, PlayIcon, PrevIcon, ReplayIcon } from '../../../ui/icons';
import { LimbIcon } from '../toolbar/LimbIcon';
import { useWakeLock } from './useWakeLock';

/**
 * Bottom bar in playback mode (replaces the toolbar): what the current step is,
 * its notes in large type, and the transport controls in the thumb zone.
 * The timer lives here; the canvas only reads the step index from the UI store.
 */
export function PlaybackBar({ project }: { project: Project }) {
  const playback = useUi((s) => s.playback);
  const speed = useUi((s) => s.speed);
  const setPlayback = useUi((s) => s.setPlayback);
  const setSpeed = useUi((s) => s.setSpeed);
  const stop = useUi((s) => s.stopPlayback);
  const beta = activeBeta(project);
  const steps = useMemo(() => playbackSteps(beta), [beta]);
  const total = steps.length;
  const index = Math.min(playback?.index ?? 0, Math.max(0, total - 1));
  const playing = !!playback?.playing && total > 0;
  const step = steps[index];
  const atEnd = index >= total - 1;

  useWakeLock(playing);

  // Advance after the step's time; stop on the last step.
  useEffect(() => {
    if (!playing || !step) return;
    const timer = setTimeout(() => {
      setPlayback(atEnd ? { index, playing: false } : { index: index + 1, playing: true });
    }, stepDuration(step, speed, beta));
    return () => clearTimeout(timer);
  }, [playing, step, index, atEnd, speed, beta, setPlayback]);

  const go = (i: number) => setPlayback({ index: Math.max(0, Math.min(total - 1, i)), playing: false });
  const toggle = () => {
    if (playing) setPlayback({ index, playing: false });
    else setPlayback({ index: atEnd ? 0 : index, playing: true });
  };
  const nextSpeed = () => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!);

  const notes = step ? stepNotes(step, beta) : [];
  const moves = lastMove(beta);

  return (
    <nav className="pb-safe flex flex-col gap-2 border-t border-line bg-panel px-2 pt-2" aria-label={t.playback.label}>
      <div className="h-1.5 overflow-hidden rounded-full bg-panel-2" aria-hidden>
        <div
          className="h-full bg-rust transition-[width] duration-300"
          style={{ width: total ? `${((index + 1) / total) * 100}%` : '0%' }}
        />
      </div>

      <div className="h-30 overflow-y-auto px-2" aria-live="polite" data-testid="playback-step">
        {!step ? (
          <p className="text-base text-muted">{t.playback.empty}</p>
        ) : step.kind === 'move' ? (
          <>
            <p className="text-xl font-bold">{t.playback.moveOf(step.move, moves)}</p>
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {step.nodes.map((n) => (
                <li key={n.id} className="flex items-center gap-1.5 text-base font-semibold">
                  <LimbIcon limb={n.limb} size={18} />
                  {[t.limb[n.limb], n.hold !== 'generic' && t.hold[n.hold]].filter(Boolean).join(' · ')}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className="text-xl font-bold">{t.marker[step.marker.kind]}</p>
            <p className="text-base font-semibold text-muted">
              {step.marker.afterMove ? t.playback.afterMove(step.marker.afterMove) : t.playback.atStart}
            </p>
          </>
        )}
        {notes.map((note, i) => (
          <p key={i} className="mt-1 border-l-[3px] border-rust pl-2.5 font-serif text-[17px] leading-snug italic">
            {note}
          </p>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <IconButton label={t.playback.exit} onClick={stop} className="rounded-xl bg-panel-2">
          <CloseIcon />
        </IconButton>
        <IconButton
          label={t.playback.prev}
          disabled={index === 0}
          onClick={() => go(index - 1)}
          className="rounded-xl bg-panel-2 disabled:opacity-35"
        >
          <PrevIcon />
        </IconButton>
        <button
          type="button"
          aria-label={playing ? t.playback.pause : atEnd && total > 1 ? t.playback.replay : t.playback.play}
          disabled={!total}
          onClick={toggle}
          className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-accent text-on-accent active:brightness-90 disabled:opacity-40"
        >
          {playing ? <PauseIcon /> : atEnd && total > 1 ? <ReplayIcon /> : <PlayIcon />}
        </button>
        <IconButton
          label={t.playback.next}
          disabled={atEnd}
          onClick={() => go(index + 1)}
          className="rounded-xl bg-panel-2 disabled:opacity-35"
        >
          <NextIcon />
        </IconButton>
        <button
          type="button"
          aria-label={`${t.playback.speed}: ${t.playback.speeds[speed]}`}
          onClick={nextSpeed}
          className="min-h-11 min-w-20 rounded-xl border border-line bg-panel px-2 text-sm font-semibold"
        >
          {t.playback.speeds[speed]}
        </button>
      </div>
      <p className="sr-only">{t.playback.stepOf(index + 1, total)}</p>
    </nav>
  );
}
