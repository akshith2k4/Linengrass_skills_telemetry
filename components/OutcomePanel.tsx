import { Section } from "@/components/Section";
import { formatPct, formatTokens } from "@/lib/format";
import type { Summary } from "@/lib/types";

export function OutcomePanel({ summary, index }: { summary: Summary; index?: string }) {
  const total = summary.runs;
  const other = Math.max(0, total - summary.clean - summary.canceled - summary.errors);
  const segments = [
    { label: "Clean", tone: "ok", count: summary.clean },
    { label: "Canceled", tone: "warn", count: summary.canceled },
    { label: "Error", tone: "bad", count: summary.errors },
    { label: "Other", tone: "muted", count: other },
  ];
  const cacheDenom = summary.inputTokens + summary.cacheTokens;
  const cacheHit = cacheDenom > 0 ? (summary.cacheTokens / cacheDenom) * 100 : null;

  return (
    <Section index={index} title="Outcomes" hint="termination reasons">
      <div className="outcome">
        <div className="outcome-bar">
          {total > 0
            ? segments.map((s) =>
                s.count > 0 ? (
                  <span
                    key={s.label}
                    className={`outcome-seg outcome-${s.tone}`}
                    style={{ width: `${(s.count / total) * 100}%` }}
                    title={`${s.label}: ${s.count}`}
                  />
                ) : null,
              )
            : null}
        </div>

        <div className="legend">
          {segments.map((s) => (
            <div key={s.label} className="legend-item">
              <span className={`legend-dot outcome-${s.tone}`} />
              <span>{s.label}</span>
              <span className="legend-val">
                {s.count}
                <span className="dim"> · {total ? Math.round((s.count / total) * 100) : 0}%</span>
              </span>
            </div>
          ))}
        </div>

        <div className="outcome-note">
          <span>
            Cache hit <strong>{cacheHit == null ? "–" : formatPct(cacheHit, 1)}</strong>
          </span>
          <span>
            Avg turn <strong>{formatTokens(summary.avgTurnTokens)} tok</strong>
          </span>
        </div>
      </div>
    </Section>
  );
}
