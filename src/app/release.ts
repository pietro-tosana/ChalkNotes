/**
 * Which build this is and how testers reach the owner. Pure helpers (tested), the
 * build-time constants are read by the callers.
 */

export type Channel = 'beta' | 'preview' | 'local';

/**
 * Where the feedback form is delivered: an address or a FormSubmit alias, set at build time
 * (`FEEDBACK_TO`, a repository variable read by the deploy workflow). Empty = no feedback form.
 * FormSubmit (formsubmit.co) turns a POST into a mail with no account and no backend of ours:
 * the first message sends the owner an activation mail, then every message arrives.
 * [M6] feedback moves to our own backend.
 */
export const FEEDBACK_TO: string = __FEEDBACK_TO__;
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

/** The fields FormSubmit mails as a table; the subject says what it is at a glance. */
export function feedbackPayload(f: Feedback, release: string, device: string): Record<string, string> {
  const from = f.from.trim();
  const first = (f.message.trim().split('\n')[0] ?? '').slice(0, 50);
  return {
    _subject: `ChalkNotes ${release} · ${f.kind}${from ? ` · ${from}` : ''}: ${first}`,
    _template: 'table',
    _captcha: 'false',
    kind: f.kind,
    from: from || '—',
    message: f.message.trim(),
    version: release,
    device,
    // Lets the owner answer straight from the mail when the tester left an address.
    ...(/^\S+@\S+\.\S+$/.test(from) ? { _replyto: from } : {}),
  };
}

export function feedbackEndpoint(to: string): string {
  return `https://formsubmit.co/ajax/${to}`;
}

/** The same message as a mail (offline, or to attach a screenshot). Spaces as %20, never `+` (iOS Mail). */
export function feedbackMailto(to: string, subject: string, body: string): string {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
