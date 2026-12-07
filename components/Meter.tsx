import { formatPct } from "@/lib/format";

export function Meter({ value, label }: { value: number | null; label?: string }) {
  const known = value != null && Number.isFinite(value);
  const pct = known ? Math.max(0, Math.min(100, value)) : 0;
  const tone = !known ? "muted" : pct >= 90 ? "ok" : pct >= 70 ? "warn" : "bad";
  return (
    <div className="meter-row">
      <div className="meter">
        <span className={`meter-fill meter-${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="meter-val">{label ?? (known ? formatPct(pct) : "–")}</span>
    </div>
  );
}
