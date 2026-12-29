// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { navigate } from '../../app/router';
import { api, errorCode } from '../../community/api';
import type { ApiErrorCode, ModerationQueue, ReportedBeta } from '../../community/protocol';
import type { LocalProfile } from '../../db/community';
import { t } from '../../i18n';
import { Button } from '../../ui/Button';
import { GradeChip } from '../library/ProjectCard';
import { longDate, useProfile, useServer } from './hooks';
import { ErrorLine, PageHeader, placeLine, Waiting } from './parts';

/** Reported and hidden betas (`#/community/moderation`), for the moderators, usable from a phone. */
export function ModerationScreen() {
  const profile = useProfile();
  return (
    <div className="flex h-full flex-col">
      <PageHeader title={t.community.moderation.title} />
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-10">
        {profile === null ? <p>{t.community.moderation.notYou}</p> : profile && <Queue profile={profile} />}
      </main>
    </div>
  );
}

function Queue({ profile }: { profile: LocalProfile }) {
  const { data, error, reload, set } = useServer(`queue ${profile.key.id}`, () => api.queue(profile.key));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<ApiErrorCode | null>(null);
  const m = t.community.moderation;
  if (error === 'not-found') return <p role="alert">{m.notYou}</p>;
  if (!data) return <Waiting error={error} onRetry={reload} />;

  const run = async (work: Promise<ModerationQueue>) => {
    setBusy(true);
    setFailed(null);
    try {
      set(await work);
    } catch (err) {
      setFailed(errorCode(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <label className="card flex min-h-14 items-center gap-3 px-4 py-2">
        <span className="flex-1">
          <span className="block text-[15px] font-semibold">{m.pause}</span>
          <span className="block text-[13px] text-muted">{m.pauseHint}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          className="size-7 shrink-0 accent-accent"
          checked={data.paused}
          disabled={busy}
          onChange={(e) => void run(api.pause(profile.key, e.target.checked))}
        />
      </label>
      <ErrorLine error={failed} />
      {data.betas.length === 0 && <p className="py-6 text-center text-[15px] text-muted">{m.empty}</p>}
      {data.betas.map((b) => (
        <Reported key={b.id} beta={b} busy={busy} profile={profile} run={(w) => void run(w)} />
      ))}
    </div>
  );
}

function Reported({ beta, busy, profile, run }: { beta: ReportedBeta; busy: boolean; profile: LocalProfile; run: (work: Promise<ModerationQueue>) => void }) {
  const [reason, setReason] = useState('');
  const c = t.community;
  const m = c.moderation;
  return (
    <article className="card flex flex-col gap-2.5 p-4" aria-label={beta.name}>
      <div>
        <h2 className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-serif text-[19px] font-semibold">{beta.name}</span>
          <GradeChip grade={beta.grade} />
        </h2>
        <p className="text-[13px] text-muted">
          {placeLine(beta)} · {c.by(beta.author)}
        </p>
        <p className="mt-1 text-[14px] font-semibold text-rust">{[m.state[beta.state], beta.reports.length > 0 && m.reported(beta.reports.length)].filter(Boolean).join(' · ')}</p>
      </div>
      {beta.reports.length > 0 && (
        <ul className="flex flex-col gap-1 text-[15px]">
          {beta.reports.map((r, i) => (
            <li key={i}>
              <span className="font-semibold">{c.reports.reasons[r.reason]}</span> <span className="text-[13px] text-muted">{longDate(r.createdAt)}</span>
              {r.text && <span className="block break-words">{r.text}</span>}
            </li>
          ))}
        </ul>
      )}
      <Button block onClick={() => navigate.publicBeta(beta.id)}>
        {m.open}
      </Button>
      <Button block disabled={busy} onClick={() => run(api.review(profile.key, beta.id, 'restore'))}>
        {beta.state === 'public' ? m.keep : m.restore}
      </Button>
      {beta.state !== 'removed' && (
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-[14px] font-semibold">
            {m.reason}
            <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className="min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-[16px] font-normal" />
          </label>
          <Button variant="danger" block disabled={busy} onClick={() => run(api.review(profile.key, beta.id, 'remove', reason))}>
            {m.remove}
          </Button>
        </div>
      )}
      <Button variant="ghost" block className="text-danger" disabled={busy} onClick={() => run(api.block(profile.key, beta.author, !beta.authorBlocked))}>
        {beta.authorBlocked ? m.unblock(beta.author) : m.block(beta.author)}
      </Button>
    </article>
  );
}
