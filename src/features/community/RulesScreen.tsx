// SPDX-License-Identifier: AGPL-3.0-only
import { COMMUNITY_CONTACT } from '../../community/api';
import { t } from '../../i18n';
import { PageHeader } from './parts';

/** Rules of the community and privacy, on their own page (`#/community/rules`) and in the first-publish sheet. */
export function RulesScreen() {
  return (
    <div className="flex h-full flex-col">
      <PageHeader title={t.community.rules.title} />
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-10">
        <RulesText />
      </main>
    </div>
  );
}

export function RulesText() {
  const r = t.community.rules;
  const email = /[^\s,;<>()]+@[^\s,;<>()]+\.[^\s,;<>()]+/.exec(COMMUNITY_CONTACT)?.[0];
  const [before, after] = email ? COMMUNITY_CONTACT.split(email) : [COMMUNITY_CONTACT];
  return (
    <div className="flex flex-col gap-4 text-[15px] leading-snug">
      <section>
        <h2 className="mb-2 font-serif text-[20px] font-semibold">{r.rules}</h2>
        <ol className="flex list-decimal flex-col gap-2 pl-6">
          {r.list.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ol>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-[20px] font-semibold">{r.privacy}</h2>
        <ul className="card divide-y divide-line" aria-label={r.kept}>
          {r.rows.map(([what, why, until]) => (
            <li key={what} className="flex flex-col gap-0.5 px-3 py-2.5">
              <span className="font-semibold">{what}</span>
              <span>
                <span className="text-muted">{r.why}:</span> {why}
              </span>
              <span>
                <span className="text-muted">{r.until}:</span> {until}
              </span>
            </li>
          ))}
        </ul>
        <p>{r.never}</p>
        <p>{r.where}</p>
        <p>{r.rights}</p>
        <p>
          {COMMUNITY_CONTACT ? `${r.contact} ` : r.noContact}
          {before}
          {email && (
            <a href={`mailto:${email}`} className="font-semibold text-accent underline underline-offset-2">
              {email}
            </a>
          )}
          {after}
        </p>
      </section>
    </div>
  );
}
