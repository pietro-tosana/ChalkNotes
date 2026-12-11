/** A number with its label: a printed figure over a handwritten word, columns split by ink rules. */
export function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="border-l-[1.5px] border-fg pl-3 first:border-l-0 first:pl-0">
      <p className="font-label text-[30px] leading-tight font-semibold">{value}</p>
      <p className="font-hand text-[17px] leading-tight">{label}</p>
    </div>
  );
}
