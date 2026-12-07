import { Meter } from "@/components/Meter";
import { Section } from "@/components/Section";
import { formatDuration, formatTokens } from "@/lib/format";
import type { HarnessRow } from "@/lib/types";

export function HarnessTable({ rows, index }: { rows: HarnessRow[]; index?: string }) {
  return (
    <Section index={index} title="Harness comparison" hint="same repo, different clients">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Harness</th>
              <th className="num">Runs</th>
              <th className="num">Devs</th>
              <th className="num">Avg wall</th>
              <th className="num">Avg tokens</th>
              <th className="meter-col">Cache hit</th>
              <th className="meter-col">Clean rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr className="empty-row">
                <td colSpan={7}>No harness data in this window.</td>
              </tr>
            ) : (
              rows.map((r) => {
                const denom = r.inputTokens + r.cacheTokens;
                const cacheHit = denom > 0 ? (r.cacheTokens / denom) * 100 : null;
                return (
                  <tr key={r.harness}>
                    <td>
                      <span className="harness-tag">{r.harness}</span>
                    </td>
                    <td className="num">{r.runs}</td>
                    <td className="num">{r.users}</td>
                    <td className="num">{formatDuration(r.avgWallMs)}</td>
                    <td className="num">{formatTokens(r.avgTokens)}</td>
                    <td className="meter-col">
                      <Meter value={cacheHit} />
                    </td>
                    <td className="meter-col">
                      <Meter value={r.cleanPct} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
