// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Voice recording with MediaRecorder: iOS Safari 14.3+ (MP4/AAC) and Android Chrome
 * (MP4 where supported, else WebM/Opus). MP4/AAC is preferred because every phone plays it back:
 * a note recorded on an Android phone must still play on a friend's iPhone after an import.
 */

/** Container/codec preference, the first one the browser can record wins. */
const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];

/** Speech only: 64 kb/s keeps three minutes around 1.4 MB (the backup file carries it in base64). */
const BITS_PER_SECOND = 64_000;

export type RecorderErrorKind = 'unsupported' | 'denied' | 'failed';

export class RecorderError extends Error {
  constructor(readonly kind: RecorderErrorKind, cause?: unknown) {
    super(`Recorder: ${kind}`, { cause });
    this.name = 'RecorderError';
  }
}

export interface Recording {
  blob: Blob;
  /** Measured by the clock: WebM files from MediaRecorder carry no duration. */
  durationMs: number;
}

export interface ActiveRecording {
  /** Stops and returns the sound. */
  stop(): Promise<Recording>;
  /** Stops and throws the sound away. */
  cancel(): void;
  /** performance.now() when the recording started. */
  readonly startedAt: number;
}

/** False on browsers without MediaRecorder and over plain HTTP (no microphone outside HTTPS). */
export function canRecord(): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

export function pickMimeType(isSupported: (type: string) => boolean = (t) => MediaRecorder.isTypeSupported(t)): string | undefined {
  return TYPES.find((t) => {
    try {
      return isSupported(t);
    } catch {
      return false;
    }
  });
}

/** Asks for the microphone (inside a tap: iOS shows its prompt) and starts recording. */
export async function startRecording(): Promise<ActiveRecording> {
  if (!canRecord()) throw new RecorderError('unsupported');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new RecorderError('denied', err);
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new RecorderError('unsupported', err);
    throw new RecorderError('failed', err);
  }
  const release = () => stream.getTracks().forEach((t) => t.stop());

  const mimeType = pickMimeType();
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: BITS_PER_SECOND });
  } catch {
    try {
      recorder = new MediaRecorder(stream); // some versions refuse the options
    } catch (err) {
      release();
      throw new RecorderError('unsupported', err);
    }
  }

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  // No timeslice: older iOS versions wrote broken files when MediaRecorder was asked for chunks.
  try {
    recorder.start();
  } catch (err) {
    release();
    throw new RecorderError('failed', err);
  }
  const startedAt = performance.now();
  let done = false;

  const finish = async (): Promise<number> => {
    const durationMs = performance.now() - startedAt;
    if (!done) {
      done = true;
      if (recorder.state !== 'inactive') recorder.stop();
      await stopped;
      release();
    }
    return durationMs;
  };

  return {
    startedAt,
    async stop() {
      const durationMs = await finish();
      const type = (recorder.mimeType || mimeType || 'audio/mp4').split(';')[0]!.trim();
      const blob = new Blob(chunks, { type });
      if (blob.size === 0) throw new RecorderError('failed');
      return { blob, durationMs };
    },
    cancel() {
      void finish();
    },
  };
}

/** "1:05" */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
