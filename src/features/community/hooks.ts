// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import { errorCode } from '../../community/api';
import type { ApiErrorCode, PublicBeta } from '../../community/protocol';
import { communityDb, type LocalProfile } from '../../db/community';
import { dateLocale } from '../../i18n';
import { drawingLook, usePrefs } from '../../store/prefs';
import { decodeBeta } from '../io/betaLink';

/** The profile of this device: null without one, undefined while it is read. */
export const useProfile = (): LocalProfile | null | undefined => useLiveQuery(() => communityDb.getProfile().catch(() => null), []);

export interface Loaded<T> {
  data: T | undefined;
  error: ApiErrorCode | null;
  reload: () => void;
  set: (data: T) => void;
}

/** Asks the server when the screen opens and whenever `key` changes; `null` waits. */
export function useServer<T>(key: string | null, ask: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ key: string | null; data?: T; error: ApiErrorCode | null }>({ key: null, error: null });
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (key === null) return;
    let live = true;
    setState((s) => ({ key, data: s.key === key ? s.data : undefined, error: null }));
    ask().then(
      (data) => live && setState({ key, data, error: null }),
      (err: unknown) => live && setState((s) => ({ ...s, error: errorCode(err) })),
    );
    return () => {
      live = false;
    };
    // `ask` is described by `key`.
  }, [key, round]);
  const reload = useCallback(() => setRound((r) => r + 1), []);
  const set = useCallback((data: T) => setState((s) => ({ ...s, data })), []);
  return { data: state.key === key ? state.data : undefined, error: state.error, reload, set };
}

export function longDate(ms: number): string {
  const date = new Date(ms);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}

/* Pictures of the public betas: drawn here from their data, one at a time, kept while the app is open. */
const pictures = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();

function draw(payload: string): Promise<string> {
  const job = queue.then(async () => {
    const [{ project }, { renderSnapshot }] = await Promise.all([decodeBeta(payload), import('../io/snapshot')]);
    return URL.createObjectURL(await renderSnapshot(project, { layoutWidth: 160, outputWidth: 168, mime: 'image/jpeg', quality: 0.8 }));
  });
  queue = job.catch(() => {});
  return job;
}

export function useBetaPicture(beta: PublicBeta): string | undefined {
  const look = drawingLook(usePrefs());
  const key = `${look} ${beta.payload}`;
  const [url, setUrl] = useState<{ key: string; url: string }>();
  useEffect(() => {
    let live = true;
    const job = pictures.get(key) ?? draw(beta.payload);
    pictures.set(key, job);
    job.then(
      (u) => live && setUrl({ key, url: u }),
      (err: unknown) => {
        console.warn('Public beta not drawn', beta.id, err);
        pictures.delete(key);
      },
    );
    return () => {
      live = false;
    };
  }, [key]);
  return url?.key === key ? url.url : undefined;
}
