import { Section } from "@/components/Section";
import type { DayCount } from "@/lib/types";

export function ActivityChart({ days, index }: { days: DayCount[]; index?: string }) {
  const max = Math.max(1, ...days.map((d) => d.runs));
  const total = days.reduce((acc, d) => acc + d.runs, 0);
  return (
    <Section index={index} title="Turn volume" hint={`${days.length} days`}>
      <div className="chart">
        <div
          className="chart-bars"
          role="img"
          aria-label={`Turns per day over ${days.length} days, ${total} turns total`}
        >
          {days.map((d) => (
            <div key={d.day} className="chart-bar-wrap" title={`${d.day} · ${d.runs} turns`}>
              <div
                className={`chart-bar${d.runs === 0 ? " is-empty" : ""}`}
                style={{ height: `${Math.max(2, (d.runs / max) * 100)}%` }}
              />
            </div>
          ))}
        </div>
        <div className="chart-axis">
          <span>{days[0]?.day.slice(5) ?? "–"}</span>
          <span>
            {total} turns · peak {max}/day
          </span>
          <span>{days[days.length - 1]?.day.slice(5) ?? "–"}</span>
        </div>
      </div>
    </Section>
  );
}
