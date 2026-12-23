// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState } from 'react';
import { audio } from '../../db/audio';
import { t } from '../../i18n';
import { addVoiceNote, deleteVoiceNote, VOICE_NOTE_MAX_MS } from '../../model/log';
import type { Project, VoiceNote } from '../../model/types';
import { Button, IconButton } from '../../ui/Button';
import { MicIcon, PauseIcon, PlayIcon, StopIcon, TrashIcon } from '../../ui/icons';
import { timeLabel } from '../editor/diary/summary';
import { canRecord, clock, RecorderError, startRecording, type ActiveRecording } from './recorder';

/** Applies a pure edit to the stored project; resolves false when the save failed. */
export type SaveEdit = (fn: (p: Project) => Project) => Promise<boolean>;

type RecState = { step: 'idle' } | { step: 'starting' } | { step: 'recording'; rec: ActiveRecording } | { step: 'saving' };

/**
 * The voice notes of one diary day: the list (play, delete) and the recorder. The sound is stored
 * first (Dexie `audio`), then the day points at it; a failed save throws the sound away again.
 */
export function VoiceNotes({ day, notes, save }: { day: string; notes: VoiceNote[]; save: SaveEdit }) {
  const [state, setState] = useState<RecState>({ step: 'idle' });
  const [error, setError] = useState<string>();
  const [elapsed, setElapsed] = useState(0);
  const recRef = useRef<ActiveRecording | null>(null);

  const finish = async () => {
    const rec = recRef.current;
    if (!rec) return;
    recRef.current = null;
    setState({ step: 'saving' });
    try {
      const { blob, durationMs } = await rec.stop();
      const audioId = await audio.add(blob, durationMs);
      const ok = await save((p) => addVoiceNote(p, day, { audioId, durationMs }));
      if (!ok) {
        await audio.remove(audioId);
        setError(t.voice.saveError);
      }
    } catch (err) {
      console.error('Voice note failed', err);
      setError(t.voice.saveError);
    }
    setState({ step: 'idle' });
  };

  const start = async () => {
    setError(undefined);
    setState({ step: 'starting' });
    try {
      const rec = await startRecording();
      recRef.current = rec;
      setElapsed(0);
      setState({ step: 'recording', rec });
    } catch (err) {
      console.error('Recording failed', err);
      const kind = err instanceof RecorderError ? err.kind : 'failed';
      setError(kind === 'denied' ? t.voice.noMic : kind === 'unsupported' ? t.voice.unsupported : t.voice.saveError);
      setState({ step: 'idle' });
    }
  };

  const remove = async (n: VoiceNote) => {
    if (await save((p) => deleteVoiceNote(p, n.id))) await audio.remove(n.audioId).catch(() => undefined);
  };

  const discard = () => {
    recRef.current?.cancel();
    recRef.current = null;
    setState({ step: 'idle' });
  };

  // The clock, the length limit, and leaving the page: a recording is kept, never lost.
  const recording = state.step === 'recording' ? state.rec : null;
  useEffect(() => {
    if (!recording) return;
    const tick = () => {
      const ms = performance.now() - recording.startedAt;
      setElapsed(ms);
      if (ms >= VOICE_NOTE_MAX_MS) void finish();
    };
    const id = window.setInterval(tick, 250);
    const onHide = () => {
      if (document.visibilityState === 'hidden') void finish();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, [recording]);

  // Leaving the diary while recording keeps what was said.
  useEffect(
    () => () => {
      if (recRef.current) void finish();
    },
    [],
  );

  return (
    <div className="mt-2 flex flex-col gap-1.5" data-testid="voice-notes">
      {notes.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-label={t.voice.list}>
          {notes.map((n) => (
            <VoiceNoteRow key={n.id} note={n} onDelete={() => void remove(n)} />
          ))}
        </ul>
      )}

      {state.step === 'recording' ? (
        <div className="flex flex-col gap-2 rounded-xl border-2 border-danger bg-page p-2.5" role="status" data-testid="voice-recording">
          <div className="flex items-center gap-2 px-1">
            <span className="size-3 shrink-0 animate-pulse rounded-full bg-danger" aria-hidden />
            <span className="flex-1 text-[15px] font-semibold">{t.voice.recording}</span>
            <span className="font-serif text-[20px] font-semibold tabular-nums" data-testid="voice-elapsed">
              {clock(elapsed)}
            </span>
          </div>
          <p className="px-1 text-xs text-muted">{t.voice.limit(VOICE_NOTE_MAX_MS / 60_000)}</p>
          <div className="grid grid-cols-[2fr_3fr] gap-2">
            <Button onClick={discard}>{t.voice.cancel}</Button>
            <Button variant="primary" onClick={() => void finish()}>
              <StopIcon />
              {t.voice.stop}
            </Button>
          </div>
        </div>
      ) : (
        canRecord() && (
          <button
            type="button"
            disabled={state.step !== 'idle'}
            onClick={() => void start()}
            className="flex min-h-11 items-center gap-1.5 self-start px-1 text-[14px] font-semibold text-accent disabled:opacity-50"
          >
            <MicIcon className="size-4" />
            {t.voice.record}
          </button>
        )
      )}
      {error && (
        <p role="alert" className="px-1 text-[13px] font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Only one voice note plays at a time, across the whole diary. */
let playing: HTMLAudioElement | null = null;

function VoiceNoteRow({ note, onDelete }: { note: VoiceNote; onDelete: () => void }) {
  // The URL is ready before the tap: iOS plays only when play() is called inside the tap itself.
  // A sound never changes, so it is read once (a live query would swap the URL mid-playback).
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let made: string | undefined;
    let cancelled = false;
    void audio.getBlob(note.audioId).then((blob) => {
      if (cancelled || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [note.audioId]);

  const el = useRef<HTMLAudioElement>(null);
  const [isPlaying, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  const total = note.durationMs;

  useEffect(
    () => () => {
      if (playing === el.current) playing = null;
    },
    [],
  );

  const toggle = () => {
    const a = el.current;
    if (!a) return;
    if (!a.paused) {
      a.pause();
      return;
    }
    if (playing && playing !== a) playing.pause();
    playing = a;
    if (a.ended || (total > 0 && a.currentTime * 1000 >= total - 50)) a.currentTime = 0;
    setFailed(false);
    a.play().catch((err: unknown) => {
      console.error('Voice note playback failed', err);
      setFailed(true);
    });
  };

  const ratio = total > 0 ? Math.min(1, pos / total) : 0;

  return (
    <li className="rounded-xl border border-line bg-page" data-testid="voice-note">
      <div className="flex items-center gap-2 py-1 pr-1 pl-1.5">
        <IconButton
          label={isPlaying ? t.voice.pause : t.voice.play}
          onClick={toggle}
          disabled={!url}
          className="rounded-full! bg-accent text-on-accent! active:brightness-90 disabled:opacity-40 [&>svg]:size-5!"
        >
          {isPlaying ? <PauseIcon /> : <PlayIcon />}
        </IconButton>
        <span className="min-w-0 flex-1">
          <span className="block h-1.5 overflow-hidden rounded-full bg-panel-2" aria-hidden>
            <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(ratio * 100)}%` }} />
          </span>
          <span className="mt-1 flex justify-between text-xs text-muted tabular-nums">
            <span>{isPlaying || pos > 0 ? `${clock(pos)} / ${clock(total)}` : clock(total)}</span>
            <span>{timeLabel(note.createdAt)}</span>
          </span>
        </span>
        {confirm ? (
          <span className="flex gap-1">
            <Button className="px-2.5! text-[14px]!" onClick={() => setConfirm(false)}>
              {t.voice.keep}
            </Button>
            <Button
              variant="danger"
              className="px-2.5! text-[14px]!"
              onClick={() => {
                el.current?.pause();
                onDelete();
              }}
            >
              {t.voice.confirmDelete}
            </Button>
          </span>
        ) : (
          <IconButton label={t.voice.delete} className="text-muted" onClick={() => setConfirm(true)}>
            <TrashIcon />
          </IconButton>
        )}
      </div>
      {failed && (
        <p role="alert" className="px-3 pb-2 text-[13px] font-semibold text-danger">
          {t.voice.playError}
        </p>
      )}
      {url && (
        <audio
          ref={el}
          src={url}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setPos(total);
          }}
          onTimeUpdate={(e) => setPos(e.currentTarget.currentTime * 1000)}
          onError={() => setFailed(true)}
        />
      )}
    </li>
  );
}
