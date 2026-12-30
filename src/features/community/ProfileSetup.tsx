// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState, type ReactNode } from 'react';
import { createProfile, recoverProfile } from '../../community/actions';
import { api, errorCode } from '../../community/api';
import { cleanUsername, formatCode, USERNAME_MAX, USERNAME_MIN, validUsername, type ApiErrorCode } from '../../community/protocol';
import type { LocalProfile } from '../../db/community';
import { t } from '../../i18n';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { CopyIcon, DownloadIcon } from '../../ui/icons';
import { canShareFile, copyText, downloadFile, shareFile } from '../io/share';
import { ErrorLine } from './parts';
import { RulesText } from './RulesScreen';

type Step = 'name' | 'rules' | 'code' | 'recover';

const FIELD = 'min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-[17px] font-normal';

/**
 * The first time a climber publishes or says thanks: a username, then the recovery code; or, with a
 * profile on another phone, username and code. One sheet whose content changes.
 */
export function ProfileSetup({ start = 'name', onDone, onClose }: { start?: 'name' | 'recover'; onDone: (profile: LocalProfile) => void; onClose: () => void }) {
  const [step, setStep] = useState<Step>(start);
  const [username, setUsername] = useState('');
  const [age, setAge] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [code, setCode] = useState('');
  const [profile, setProfile] = useState<LocalProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const free = useNameFree(username, step === 'name');
  const s = t.community.setup;

  const go = (next: Step) => {
    setError(null);
    setStep(next);
  };

  const run = async (work: () => Promise<LocalProfile>, then: (p: LocalProfile) => void) => {
    setBusy(true);
    setError(null);
    try {
      then(await work());
    } catch (err) {
      setError(errorCode(err));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'rules') {
    return (
      <BottomSheet
        open
        title={t.community.rules.title}
        onClose={() => go('name')}
        footer={
          <Button block onClick={() => go('name')}>
            {s.back}
          </Button>
        }
      >
        <RulesText />
      </BottomSheet>
    );
  }

  if (step === 'code' && profile) {
    return (
      <BottomSheet
        open
        title={s.codeTitle}
        onClose={onClose}
        footer={
          <Button variant="primary" block onClick={() => onDone(profile)}>
            {s.saved}
          </Button>
        }
      >
        <CodeCard profile={profile} />
      </BottomSheet>
    );
  }

  if (step === 'recover') {
    return (
      <BottomSheet
        open
        title={s.recoverTitle}
        onClose={onClose}
        footer={
          <Button variant="primary" block disabled={busy || !username.trim() || !code.trim()} onClick={() => void run(() => recoverProfile(username, code), onDone)}>
            {s.recover}
          </Button>
        }
      >
        <div className="flex flex-col gap-3 pb-2">
          <p className="text-[15px]">{s.recoverText}</p>
          <NameField value={username} onChange={setUsername} />
          <label className="flex flex-col gap-1 text-[15px] font-semibold">
            {s.codeLabel}
            <input
              className={`${FIELD} font-mono tracking-wide uppercase`}
              value={code}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <ErrorLine error={error} />
        </div>
      </BottomSheet>
    );
  }

  const cleaned = cleanUsername(username);
  const wrong = cleaned.length >= USERNAME_MIN && !validUsername(cleaned);
  const status = wrong ? t.community.errors['name-invalid'] : free === false ? t.community.errors['name-taken'] : free ? s.free : s.hint;
  return (
    <BottomSheet
      open
      title={s.title}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          block
          disabled={busy || !validUsername(cleaned) || free === false || !age || !accepted}
          onClick={() =>
            void run(
              () => createProfile(username),
              (p) => {
                setProfile(p);
                go('code');
              },
            )
          }
        >
          {s.go}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 pb-1">
        <p className="text-[15px]">{s.text}</p>
        <div>
          <NameField value={username} onChange={setUsername} />
          <p role="status" className={`mt-1 text-[14px] ${wrong || free === false ? 'font-semibold text-danger' : free ? 'text-accent' : 'text-muted'}`}>
            {cleaned && cleaned !== username.trim() && !wrong ? `${cleaned} · ` : ''}
            {status}
          </p>
        </div>
        <div className="card divide-y divide-line">
          <Check checked={age} onChange={setAge}>
            {s.age}
          </Check>
          <div className="flex items-center">
            <Check checked={accepted} onChange={setAccepted}>
              {s.acceptBefore}
              {s.acceptLink}
            </Check>
          </div>
        </div>
        <Button variant="ghost" className="-my-1 self-start text-accent underline underline-offset-4" onClick={() => go('rules')}>
          {t.community.profile.rules}
        </Button>
        <ErrorLine error={error} />
        <Button block onClick={() => go('recover')}>
          {s.haveOne}
        </Button>
      </div>
    </BottomSheet>
  );
}

function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-[15px] font-semibold">
      {t.community.setup.name}
      <input
        className={FIELD}
        value={value}
        maxLength={USERNAME_MAX + 4}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-[15px]">
      <input type="checkbox" className="size-6 shrink-0 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

/** Asks the server once the climber stops typing; undefined = not known (yet, or offline). */
function useNameFree(typed: string, on: boolean): boolean | undefined {
  const name = cleanUsername(typed);
  const [answer, setAnswer] = useState<{ name: string; free: boolean }>();
  useEffect(() => {
    if (!on || !validUsername(name)) return;
    let live = true;
    const timer = setTimeout(() => {
      api.nameFree(name).then(
        (free) => live && setAnswer({ name, free }),
        () => {},
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [name, on]);
  return answer?.name === name ? answer.free : undefined;
}

/** The recovery code in big letters, to copy or to keep as an image. */
export function CodeCard({ profile }: { profile: LocalProfile }) {
  const s = t.community.setup;
  const [copied, setCopied] = useState(false);
  const code = formatCode(profile.code);
  const save = async () => {
    const file = await codeImage(profile.username, code);
    if (canShareFile(file)) await shareFile(file, s.codeLabel).catch((err: unknown) => console.warn('Code image not shared', err));
    else downloadFile(file);
  };
  return (
    <div className="flex flex-col gap-3 pb-2">
      <p className="text-[15px]">{s.codeText}</p>
      <div className="rounded-xl border border-line bg-paper px-3 py-4 text-center">
        <p className="text-[14px] text-muted">{profile.username}</p>
        <p data-testid="recovery-code" className="font-mono text-[22px] leading-snug font-semibold tracking-wide break-words select-text">
          {code}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => void copyText(code).then(setCopied)}>
          <CopyIcon />
          {s.copy}
        </Button>
        <Button onClick={() => void save()}>
          <DownloadIcon />
          {s.saveImage}
        </Button>
      </div>
      <p role="status" className="text-[14px] text-muted">
        {copied ? s.copied : s.codeLater}
      </p>
    </div>
  );
}

async function codeImage(username: string, code: string): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 480;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#f4ecd9';
  g.fillRect(0, 0, 1000, 480);
  g.fillStyle = '#23201b';
  g.textAlign = 'center';
  g.font = '600 44px system-ui, sans-serif';
  g.fillText(`ChalkNotes · ${t.community.setup.codeLabel}`, 500, 120, 920);
  g.font = '40px system-ui, sans-serif';
  g.fillText(username, 500, 200, 920);
  g.font = '700 74px ui-monospace, Menlo, monospace';
  g.fillText(code, 500, 330, 920);
  const blob = await new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('No image'))), 'image/png'));
  return new File([blob], `chalknotes-${username}.png`, { type: 'image/png' });
}
