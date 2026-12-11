/** A number with its label, for the summary tiles. */
export function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-line bg-panel px-3 py-2">
      <p className="text-xl font-bold">{value}</p>
      <p className="text-xs font-semibold text-muted">{label}</p>
    </div>
  );
}
