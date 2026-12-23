// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { t } from '../../i18n';
import {
  channelOf,
  deviceLines,
  FEEDBACK_KINDS,
  FEEDBACK_MAX,
  FEEDBACK_ENDPOINT,
  FEEDBACK_KEY,
  FEEDBACK_TIMEOUT_MS,
  FEEDBACK_TO,
  feedbackMailto,
  feedbackPayload,
  releaseName,
  type FeedbackKind,
} from '../../app/release';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { Segmented } from '../../ui/Segmented';

type Status = 'idle' | 'sending' | 'sent' | 'failed';

/** `Beta 1`, or `Beta 1 (dev preview)` on the dev link, so a tester knows which app they have. */
export function versionLabel(): string {
  const name = releaseName(__APP_VERSION__);
  return channelOf(__APP_CHANNEL__) === 'beta' ? name : `${name} (${t.profile.preview})`;
}

function device(): string {
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return deviceLines(versionLabel(), __BUILD_ID__, {
    userAgent: navigator.userAgent,
    screen: `${window.screen.width}×${window.screen.height}`,
    language: navigator.language,
    installed: standalone,
    theme: document.documentElement.dataset.theme ?? 'light',
  });
}

/**
 * The testers' form: a message goes to the owner's mailbox through Web3Forms, with the version
 * and the phone added. Offline, to attach a screenshot, or when no form key is set, the same
 * text opens as an email.
 */
export function FeedbackSheet({ open, onClose, name }: { open: boolean; onClose: () => void; name: string }) {
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [message, setMessage] = useState('');
  const [from, setFrom] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState<Status>('idle');
  const sender = from ?? name;

  const close = () => {
    if (status === 'sent') {
      setMessage('');
      setStatus('idle');
    }
    onClose();
  };

  const byMail = /^\S+@\S+\.\S+$/.test(FEEDBACK_TO)
    ? feedbackMailto(FEEDBACK_TO, t.profile.feedbackSubject(versionLabel()), `${message.trim()}\n\n—\n${device()}`)
    : undefined;

  const send = async () => {
    if (!FEEDBACK_KEY) {
      if (byMail) window.location.href = byMail;
      return;
    }
    setStatus('sending');
    // A service that does not answer must not keep the button spinning: give up after a while.
    const abort = new AbortController();
    const timer = window.setTimeout(() => abort.abort(), FEEDBACK_TIMEOUT_MS);
    try {
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(feedbackPayload(FEEDBACK_KEY, { kind, message, from: sender }, versionLabel(), device())),
        signal: abort.signal,
      });
      const body = (await res.json().catch(() => ({}))) as { success?: string | boolean };
      setStatus(res.ok && body.success !== false && String(body.success) !== 'false' ? 'sent' : 'failed');
    } catch {
      setStatus('failed');
    } finally {
      window.clearTimeout(timer);
    }
  };

  return (
    <BottomSheet
      open={open}
      title={t.profile.feedbackSend}
      onClose={close}
      footer={
        status === 'sent' ? (
          <Button variant="primary" block onClick={close}>
            {t.actions.close}
          </Button>
        ) : (
          <Button variant="primary" block disabled={!message.trim() || status === 'sending'} onClick={() => void send()}>
            {status === 'sending' ? t.profile.feedbackSending : t.profile.feedbackSend}
          </Button>
        )
      }
    >
      {status === 'sent' ? (
        <p role="status" className="py-6 text-center font-serif text-[20px]">
          {t.profile.feedbackSent}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <Segmented
            label={t.profile.feedbackKind}
            value={kind}
            options={FEEDBACK_KINDS.map((k) => ({ value: k, label: t.profile.feedbackKinds[k] }))}
            onChange={setKind}
          />
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-muted">{t.profile.feedbackMessage}</span>
            <textarea
              rows={6}
              maxLength={FEEDBACK_MAX}
              value={message}
              placeholder={t.profile.feedbackPlaceholder}
              className="rounded-xl border border-line bg-paper p-3 text-fg placeholder:text-muted"
              onChange={(e) => {
                setMessage(e.target.value);
                if (status === 'failed') setStatus('idle');
              }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-semibold text-muted">{t.profile.feedbackFrom}</span>
            <input
              className="min-h-11 rounded-xl border border-line bg-paper px-3 text-fg"
              value={sender}
              maxLength={80}
              autoComplete="email"
              onChange={(e) => setFrom(e.target.value)}
            />
            <span className="text-xs text-muted">{t.profile.feedbackFromHint}</span>
          </label>
          <p className="text-xs text-muted">{t.profile.feedbackDevice}</p>
          {status === 'failed' && (
            <p role="alert" className="rounded-xl bg-rust-soft px-3 py-2 text-[14px] text-fg">
              {t.profile.feedbackFailed}
            </p>
          )}
          {byMail && (
            <a href={byMail} className="flex min-h-11 items-center text-[14px] font-semibold text-accent underline">
              {t.profile.feedbackByMail}
            </a>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
