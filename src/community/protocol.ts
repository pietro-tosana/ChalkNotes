// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the app and the community server (`server/`) agree on: names, limits, shapes and how a
 * request is signed. Pure, imported by both sides.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
/** Lower case letters, digits and single underscores inside: easy to say, no look-alike alphabets. */
const USERNAME = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
const RESERVED = ['chalknotes', 'admin', 'administrator', 'moderator', 'mod', 'support', 'staff', 'official', 'null', 'undefined'];

/** What the climber typed, as it would be stored. */
export const cleanUsername = (typed: string) => typed.trim().toLowerCase().replace(/[\s.-]+/g, '_');

export function validUsername(name: string): boolean {
  return name.length >= USERNAME_MIN && name.length <= USERNAME_MAX && USERNAME.test(name) && !RESERVED.includes(name.replace(/_/g, ''));
}

/** Without 0/O, 1/I/L and U: it is copied by hand. 16 of these 30 letters are 78 random bits. */
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 16;

export function newRecoveryCode(): string {
  let code = '';
  while (code.length < CODE_LENGTH) {
    // Bytes that would favour some letters are thrown away.
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      if (code.length < CODE_LENGTH && b < 256 - (256 % CODE_ALPHABET.length)) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
    }
  }
  return code;
}

/** 'K7MD-2RXP-9HWT-QC4V' */
export const formatCode = (code: string) => code.match(/.{1,4}/g)?.join('-') ?? '';
/** The code as typed or pasted, with or without dashes. */
export const cleanCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const REPORT_REASONS = ['offensive', 'access', 'personal', 'copied', 'wrong', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_TEXT_MAX = 500;
/** Two different people: the beta is hidden until a moderator looks. */
export const REPORTS_TO_HIDE = 2;
export const PUBLISH_PER_DAY = 10;
/** Far more than a real beta (a few hundred characters to a few thousand). */
export const PAYLOAD_MAX = 60_000;

export type ApiErrorCode =
  | 'bad-request'
  | 'bad-signature'
  | 'clock'
  | 'no-profile'
  | 'name-invalid'
  | 'name-taken'
  | 'wrong-code'
  | 'blocked'
  | 'paused'
  | 'limit'
  | 'no-place'
  | 'empty'
  | 'not-found'
  | 'server'
  /** Made by the app: no answer. */
  | 'offline';

/** A crag with public betas, for the map. */
export interface PublicPlace {
  key: string;
  name: string;
  area?: string;
  lat: number;
  lon: number;
  count: number;
}

export interface PublicBeta {
  id: string;
  author: string;
  payload: string;
  name: string;
  grade?: string;
  style: 'boulder' | 'lead';
  area?: string;
  sector?: string;
  moves: number;
  notes: boolean;
  place: { key: string; name: string; lat: number; lon: number };
  thanks: number;
  createdAt: number;
  updatedAt: number;
}

export interface OpenBeta extends PublicBeta {
  /** Asked by its author, or already thanked by who asks (signed requests only). */
  mine: boolean;
  thanked: boolean;
}

export type HiddenState = 'public' | 'checking' | 'removed';

export interface MyBeta extends PublicBeta {
  state: HiddenState;
  /** Why a moderator removed it. */
  reason?: string;
}

export interface MyProfile {
  username: string;
  moderator: boolean;
  blocked: boolean;
  betas: MyBeta[];
}

export interface ReportedBeta extends MyBeta {
  authorBlocked: boolean;
  reports: { reason: ReportReason; text?: string; createdAt: number }[];
}

export interface ModerationQueue {
  paused: boolean;
  betas: ReportedBeta[];
}

/* ─────────────────────────── Signed requests ─────────────────────────── */

/** ECDSA P-256: the one WebCrypto signature every phone browser and server has. */
export const KEY_ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' } as const;
export const SIGN_ALGORITHM = { name: 'ECDSA', hash: 'SHA-256' } as const;
export const HEADERS = { key: 'x-chalk-key', time: 'x-chalk-time', signature: 'x-chalk-signature' } as const;
/** How far the phone's clock may be from the server's before the request is refused as old. */
export const CLOCK_SLACK_MS = 5 * 60_000;

export async function sha256(text: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

/** What is signed: changing the method, the path, the time or one letter of the body breaks it. */
export async function signedText(method: string, path: string, time: string, body: string): Promise<Uint8Array<ArrayBuffer>> {
  return new TextEncoder().encode([method.toUpperCase(), path, time, await sha256(body)].join('\n'));
}

/** The name of a public key: the server looks it up by this. */
export const keyIdOf = async (publicKey: string) => (await sha256(publicKey)).slice(0, 22);

export function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
