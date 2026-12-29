// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { api, errorCode } from '../../community/api';
import { REPORT_REASONS, REPORT_TEXT_MAX, type ApiErrorCode, type PublicBeta, type ReportReason } from '../../community/protocol';
import { communityDb } from '../../db/community';
import { t } from '../../i18n';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { ErrorLine } from './parts';

/** Reports a beta, with or without a profile. */
export function ReportSheet({ beta, onClose }: { beta: PublicBeta; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const r = t.community.reports;

  const send = async () => {
    if (!reason) return;
    setState('sending');
    setError(null);
    try {
      await api.report(beta.id, reason, text, await communityDb.reporterId());
      setState('sent');
    } catch (err) {
      setError(errorCode(err));
      setState('idle');
    }
  };

  if (state === 'sent') {
    return (
      <BottomSheet
        open
        title={r.title}
        onClose={onClose}
        footer={
          <Button variant="primary" block onClick={onClose}>
            {t.actions.close}
          </Button>
        }
      >
        <p role="status" className="pb-2 text-[16px]">
          {r.sent}
        </p>
      </BottomSheet>
    );
  }
  return (
    <BottomSheet
      open
      title={r.title}
      onClose={onClose}
      footer={
        <Button variant="primary" block disabled={!reason || state === 'sending'} onClick={() => void send()}>
          {r.send}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-[15px]">{r.text(beta.name, beta.author)}</p>
        <div className="card divide-y divide-line" role="radiogroup" aria-label={r.title}>
          {REPORT_REASONS.map((value) => (
            <label key={value} className="flex min-h-12 items-center gap-3 px-3 py-2 text-[15px]">
              <input type="radio" name="reason" className="size-5 shrink-0 accent-accent" checked={reason === value} onChange={() => setReason(value)} />
              {r.reasons[value]}
            </label>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-[15px] font-semibold">
          {r.explain}
          <textarea
            rows={2}
            value={text}
            maxLength={REPORT_TEXT_MAX}
            onChange={(e) => setText(e.target.value)}
            className="w-full resize-none rounded-xl border border-line bg-paper px-3 py-2 text-[16px] font-normal"
          />
        </label>
        <p className="text-[14px] text-muted">{r.rule}</p>
        <ErrorLine error={error} />
      </div>
    </BottomSheet>
  );
}
