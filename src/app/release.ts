// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Which build this is and how testers reach the owner. Pure helpers (tested), the
 * build-time constants are read by the callers.
 */

export type Channel = 'beta' | 'preview' | 'local';

/**
 * Where testers' feedback goes, both set at build time from repository variables read by the
 * deploy workflow:
 * - `FEEDBACK_KEY`: a Web3Forms access key (web3forms.com, free, no backend of ours). The key
 *   is an alias of the owner's mailbox, safe in client code. Empty = no form, only the mail.
 * - `FEEDBACK_TO`: the owner's address, for the "send it as an email" path (screenshots,
 *   offline, or the form service down).
 * Neither set = no feedback section. [M6] feedback moves to our own backend.
 */
export const FEEDBACK_KEY: string = __FEEDBACK_KEY__;
export const FEEDBACK_TO: string = __FEEDBACK_TO__;
/** A form send that takes longer than this is given up, so the button never spins for minutes. */
export const FEEDBACK_TIMEOUT_MS = 15_000;
export const FEEDBACK_MAX = 3000;

export const FEEDBACK_KINDS = ['bug', 'idea', 'other'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

/** `1.0.0-beta.1` → `Beta 1`; anything else is shown as it is. */
export function releaseName(version: string): string {
  const beta = /-beta\.(\d+)$/.exec(version);
  return beta ? `Beta ${beta[1]}` : version;
}

export function channelOf(raw: string): Channel {
  return raw === 'beta' || raw === 'preview' ? raw : 'local';
}

export interface DeviceInfo {
  userAgent: string;
  screen: string;
  language: string;
  installed: boolean;
  theme: string;
}

/** One line per fact, so a bug report says what it ran on. */
export function deviceLines(release: string, build: string, d: DeviceInfo): string {
  return [
    `ChalkNotes ${release} (${build})`,
    d.userAgent,
    `Screen ${d.screen} · ${d.language} · ${d.theme} · ${d.installed ? 'Home Screen app' : 'browser'}`,
  ].join('\n');
}

export interface Feedback {
  kind: FeedbackKind;
  message: string;
  from: string;
}

/** The fields Web3Forms mails; the subject says what it is at a glance. */
export function feedbackPayload(key: string, f: Feedback, release: string, device: string): Record<string, string> {
  const from = f.from.trim();
  const first = (f.message.trim().split('\n')[0] ?? '').slice(0, 50);
  return {
    access_key: key,
    subject: `ChalkNotes ${release} · ${f.kind}${from ? ` · ${from}` : ''}: ${first}`,
    from_name: 'ChalkNotes',
    kind: f.kind,
    from: from || '—',
    message: f.message.trim(),
    version: release,
    device,
    // Lets the owner answer straight from the mail when the tester left an address.
    ...(/^\S+@\S+\.\S+$/.test(from) ? { replyto: from } : {}),
  };
}

export const FEEDBACK_ENDPOINT = 'https://api.web3forms.com/submit';

/** The same message as a mail (offline, or to attach a screenshot). Spaces as %20, never `+` (iOS Mail). */
export function feedbackMailto(to: string, subject: string, body: string): string {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
