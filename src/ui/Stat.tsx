// SPDX-License-Identifier: AGPL-3.0-only
/** A number with its label, in a small card (summary tiles). */
export function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="card px-3 py-2.5">
      <p className="font-serif text-[26px] leading-none font-semibold">{value}</p>
      <p className="mt-1 text-[13px] text-muted">{label}</p>
    </div>
  );
}
