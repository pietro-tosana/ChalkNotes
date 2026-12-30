// SPDX-License-Identifier: AGPL-3.0-only
import { signedHeaders, type DeviceKey } from './keys';
import type { ApiErrorCode, ModerationQueue, MyBeta, MyProfile, OpenBeta, PublicBeta, PublicPlace, ReportReason } from './protocol';

/** The community server this build talks to; without one the app is the personal notebook alone. */
export const COMMUNITY_URL: string = __COMMUNITY_URL__;
export const COMMUNITY_ON = COMMUNITY_URL !== '';
/** Who runs the server, name and email, for the privacy page. */
export const COMMUNITY_CONTACT: string = __COMMUNITY_CONTACT__;

const TIMEOUT_MS = 15_000;

export class CommunityError extends Error {
  constructor(readonly code: ApiErrorCode) {
    super(`Community: ${code}`);
    this.name = 'CommunityError';
  }
}

export const errorCode = (err: unknown): ApiErrorCode => (err instanceof CommunityError ? err.code : 'server');

async function call<T>(method: string, path: string, key?: DeviceKey | null, data?: unknown): Promise<T> {
  const body = data === undefined ? '' : JSON.stringify(data);
  const headers = key ? await signedHeaders(key, method, path, body) : {};
  let res: Response;
  let answer: unknown;
  try {
    res = await fetch(COMMUNITY_URL + path, { method, headers, signal: AbortSignal.timeout(TIMEOUT_MS), ...(body ? { body } : {}) });
    answer = await res.json();
  } catch (err) {
    console.warn('Community server not reached', err);
    throw new CommunityError('offline');
  }
  if (!res.ok) throw new CommunityError((answer as { error?: ApiErrorCode }).error ?? 'server');
  return answer as T;
}

const beta = (id: string) => `/v1/betas/${encodeURIComponent(id)}`;

export const api = {
  places: async () => (await call<{ places: PublicPlace[] }>('GET', '/v1/places')).places,
  latest: async () => (await call<{ betas: PublicBeta[] }>('GET', '/v1/betas')).betas,
  atPlace: async (key: string) => (await call<{ betas: PublicBeta[] }>('GET', `/v1/betas?place=${encodeURIComponent(key)}`)).betas,
  beta: async (id: string, key?: DeviceKey | null) => (await call<{ beta: OpenBeta }>('GET', beta(id), key)).beta,
  nameFree: async (name: string) => (await call<{ free: boolean }>('GET', `/v1/names/${encodeURIComponent(name)}`)).free,
  authors: async (names: string[]) => (await call<{ authors: Record<string, number> }>('GET', `/v1/authors?names=${names.map(encodeURIComponent).join(',')}`)).authors,

  signUp: (username: string, recovery: string, key: DeviceKey) => call<{ username: string }>('POST', '/v1/profiles', key, { username, recovery, publicKey: key.publicKey }),
  recover: (username: string, code: string, key: DeviceKey) => call<{ username: string }>('POST', '/v1/keys', key, { username, code, publicKey: key.publicKey }),
  me: (key: DeviceKey) => call<MyProfile>('GET', '/v1/me', key),
  exportMe: (key: DeviceKey) => call<unknown>('GET', '/v1/me/export', key),
  deleteMe: (key: DeviceKey) => call<unknown>('DELETE', '/v1/me', key),

  publish: async (key: DeviceKey, id: string, payload: string, pin?: { lat: number; lon: number }) =>
    (await call<{ beta: MyBeta }>('PUT', beta(id), key, { payload, ...(pin ? { pin } : {}) })).beta,
  remove: (key: DeviceKey, id: string) => call<unknown>('DELETE', beta(id), key),
  thank: async (key: DeviceKey, id: string, on: boolean) => (await call<{ thanks: number }>(on ? 'PUT' : 'DELETE', `${beta(id)}/thanks`, key)).thanks,
  report: (id: string, reason: ReportReason, text: string, reporter: string) =>
    call<unknown>('POST', `${beta(id)}/reports`, null, { reason, reporter, ...(text.trim() ? { text: text.trim() } : {}) }),

  queue: (key: DeviceKey) => call<ModerationQueue>('GET', '/v1/moderation', key),
  review: (key: DeviceKey, id: string, action: 'restore' | 'remove', reason?: string) =>
    call<ModerationQueue>('POST', `/v1/moderation/betas/${encodeURIComponent(id)}`, key, { action, ...(reason?.trim() ? { reason: reason.trim() } : {}) }),
  block: (key: DeviceKey, username: string, blocked: boolean) => call<ModerationQueue>('POST', `/v1/moderation/profiles/${encodeURIComponent(username)}`, key, { blocked }),
  pause: (key: DeviceKey, paused: boolean) => call<ModerationQueue>('POST', '/v1/moderation/paused', key, { paused }),
};
