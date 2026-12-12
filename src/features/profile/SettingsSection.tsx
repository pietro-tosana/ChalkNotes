import type { ReactNode } from 'react';
import { thumbs } from '../../db/thumbs';
import { isLocale, LOCALE_NAMES, LOCALES, setLocale, t, useLocale } from '../../i18n';
import { LIMB_HEX, LIMB_HEX_DARK, LIMB_PALETTE, setPrefs, usePrefs, type LimbColorName, type Prefs } from '../../store/prefs';
import { ChevronDownIcon } from '../../ui/icons';
import { SectionTitle } from '../../ui/ScreenHeader';

/**
 * Profile › Settings: every personal option lives here, the ones of today (theme, language,
 * arrows, hand colours) and, announced, the ones that come with accounts and the community.
 * All are device preferences, never part of a project.
 */
export function SettingsSection() {
  const prefs = usePrefs();
  const locale = useLocale();

  // Theme, colours and arrows are drawn into the library previews: redraw them.
  const setDrawing = (patch: Partial<Prefs>) => {
    setPrefs(patch);
    void thumbs.clear();
  };

  return (
    <>
      <section>
        <SectionTitle>{t.profile.settings}</SectionTitle>
        <div className="card divide-y divide-line">
          <SwitchRow label={t.settings.darkMode} checked={prefs.theme === 'dark'} onChange={(on) => setDrawing({ theme: on ? 'dark' : 'light' })} />

          <label className="relative flex min-h-12 items-center gap-3 px-4">
            <span className="flex-1 text-[15px] font-semibold text-fg">{t.profile.language}</span>
            <span className="flex items-center gap-1 text-[15px] text-muted" aria-hidden>
              {LOCALE_NAMES[locale]}
              <ChevronDownIcon />
            </span>
            {/* The native picker (a wheel on iOS) covers the whole row, so any tap on it opens it. */}
            <select
              className="absolute inset-0 min-h-11 w-full cursor-pointer appearance-none opacity-0"
              value={locale}
              onChange={(e) => {
                if (isLocale(e.target.value)) setLocale(e.target.value);
              }}
            >
              {LOCALES.map((l) => (
                <option key={l} value={l}>
                  {LOCALE_NAMES[l]}
                </option>
              ))}
            </select>
          </label>

          <SwitchRow
            label={t.settings.arrows}
            hint={t.settings.arrowsHint}
            checked={prefs.arrows}
            onChange={(arrows) => setDrawing({ arrows })}
          />

          <ColorRow label={t.settings.leftColor} value={prefs.left} other={prefs.right} dark={prefs.theme === 'dark'} onChange={(left) => setDrawing({ left })} />
          <ColorRow label={t.settings.rightColor} value={prefs.right} other={prefs.left} dark={prefs.theme === 'dark'} onChange={(right) => setDrawing({ right })} />
        </div>
      </section>

      <SoonCard title={t.settings.community} text={t.settings.communityHint}>
        <SwitchRow label={t.settings.privateProfile} checked={false} disabled onChange={() => {}} />
        <SwitchRow label={t.settings.shareBeta} checked={false} disabled onChange={() => {}} />
      </SoonCard>

      <SoonCard title={t.profile.account} text={t.profile.accountText}>
        <StaticRow label={t.settings.username} />
        <StaticRow label={t.settings.emailPassword} />
      </SoonCard>
    </>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className={`flex min-h-12 items-center gap-3 px-4 py-2 ${disabled ? 'opacity-50' : ''}`}>
      <span className="flex-1">
        <span className="block text-[15px] font-semibold text-fg">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="size-7 shrink-0 accent-accent"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

/** One swatch per colour of the palette; the other side's colour is marked, and picking it swaps the two. */
function ColorRow({
  label,
  value,
  other,
  dark,
  onChange,
}: {
  label: string;
  value: LimbColorName;
  other: LimbColorName;
  dark: boolean;
  onChange: (c: LimbColorName) => void;
}) {
  return (
    <div className="px-4 pt-3 pb-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-semibold text-fg">{label}</span>
        <span className="text-[13px] text-muted">{t.settings.colors[value]}</span>
      </div>
      <div className="mt-1 grid grid-cols-7" role="radiogroup" aria-label={label}>
        {LIMB_PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={c === value}
            aria-label={t.settings.colors[c]}
            onClick={() => onChange(c)}
            className="flex min-h-11 min-w-11 items-center justify-center"
          >
            <span
              className={`block size-8 rounded-full ${c === value ? 'ring-3 ring-fg ring-offset-2 ring-offset-panel' : c === other ? 'opacity-35' : ''}`}
              style={{ background: (dark ? LIMB_HEX_DARK : LIMB_HEX)[c] }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function SoonCard({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section>
      <SectionTitle action={<span className="rounded-full bg-rust-soft px-2.5 py-0.5 text-[12px] font-semibold text-rust">{t.explore.soon}</span>}>
        {title}
      </SectionTitle>
      <div className="card divide-y divide-line">
        {children}
        <p className="px-4 py-3 text-[13px] text-muted">{text}</p>
      </div>
    </section>
  );
}

function StaticRow({ label }: { label: string }) {
  return (
    <div className="flex min-h-12 items-center gap-3 px-4 opacity-50" aria-disabled>
      <span className="flex-1 text-[15px] font-semibold text-fg">{label}</span>
      <span className="text-[15px] text-muted">—</span>
    </div>
  );
}
