import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { uiState } from '../../db/uiState';
import { LOCALE_NAMES, LOCALES, setLocale, t, useLocale } from '../../i18n';
import { totals } from '../../model/overview';
import type { Project } from '../../model/types';
import { Button } from '../../ui/Button';
import { DownloadIcon, UserIcon } from '../../ui/icons';
import { ScreenHeader, SectionTitle } from '../../ui/ScreenHeader';
import { Segmented } from '../../ui/Segmented';
import { Stat } from '../../ui/Stat';
import { startImport } from '../library/LibrarySheets';

type Storage = { persisted?: boolean; usage?: number } | null;

/** Profile, local to this device until accounts arrive with the cloud sync (M6). */
export function ProfileScreen({ list }: { list: Project[] }) {
  const stored = useLiveQuery(() => uiState.getProfileName(), []);
  const [name, setName] = useState<string | undefined>(undefined);
  const all = totals(list);
  const locale = useLocale();
  const [storage, setStorage] = useState<Storage>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : undefined;
        const usage = navigator.storage?.estimate ? (await navigator.storage.estimate()).usage : undefined;
        if (!cancelled) setStorage({ persisted, usage });
      } catch {
        if (!cancelled) setStorage({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <ScreenHeader title={t.profile.title} />
      <div className="flex flex-col gap-5 px-4 pt-1 pb-4">
        <section className="flex items-center gap-3 pt-1">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full border-[1.5px] border-fg bg-paper text-fg">
            <UserIcon />
          </span>
          <label className="min-w-0 flex-1">
            <span className="block font-label text-[12px] font-medium tracking-[0.16em] text-fg uppercase">{t.profile.name}</span>
            <input
              className="block min-h-11 w-full border-0 border-b-[1.5px] border-fg bg-transparent px-1 font-hand text-[22px] text-fg placeholder:text-muted/60 focus:outline-none"
              value={name ?? stored ?? ''}
              placeholder={t.profile.namePlaceholder}
              maxLength={40}
              autoComplete="given-name"
              enterKeyHint="done"
              onChange={(e) => {
                setName(e.target.value);
                void uiState.setProfileName(e.target.value.trim() ? e.target.value : '');
              }}
            />
            <span className="mt-1 block font-type text-xs text-muted">{t.profile.nameHint}</span>
          </label>
        </section>

        <section>
          <SectionTitle>{t.profile.language}</SectionTitle>
          <Segmented
            label={t.profile.language}
            value={locale}
            options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))}
            onChange={setLocale}
          />
        </section>

        <section>
          <SectionTitle>{t.profile.stats}</SectionTitle>
          <div className="grid grid-cols-2 gap-y-2 [&>*:nth-child(odd)]:border-l-0 [&>*:nth-child(odd)]:pl-0" data-testid="profile-stats">
            <Stat label={t.profile.projects} value={all.projects} />
            <Stat label={t.profile.sent} value={all.sent} />
            <Stat label={t.profile.attempts} value={all.attempts} />
            <Stat label={t.profile.days} value={all.days} />
          </div>
        </section>

        <section>
          <SectionTitle>{t.profile.backup}</SectionTitle>
          <p className="mb-2 font-type text-[13px] text-muted">{t.profile.backupHint}</p>
          <Button block onClick={startImport}>
            <DownloadIcon />
            {t.io.import}
          </Button>
        </section>

        <section>
          <SectionTitle>{t.profile.storage}</SectionTitle>
          <div className="border-[1.5px] border-fg bg-paper px-3 py-2 font-type text-[13px]">
            <p className={storage?.persisted === false ? 'text-fg' : 'text-muted'}>
              {storage?.persisted === true
                ? t.profile.persisted
                : storage?.persisted === false
                  ? t.profile.notPersisted
                  : t.profile.unknown}
            </p>
            {storage?.usage !== undefined && <p className="mt-1 text-muted">{t.profile.used(formatSize(storage.usage))}</p>}
          </div>
        </section>

        <section className="border-[1.5px] border-dashed border-fg/60 p-4">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 font-hand text-[19px] font-bold">{t.profile.account}</h2>
            <span className="stamp text-[11px] text-crayon">{t.explore.soon}</span>
          </div>
          <p className="mt-2 font-type text-[13px] text-muted">{t.profile.accountText}</p>
        </section>

        <p className="text-center text-xs text-muted" data-testid="build-id">
          {t.profile.version} {__BUILD_ID__}
        </p>
      </div>
    </>
  );
}


function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
