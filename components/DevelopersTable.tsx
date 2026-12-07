import { Meter } from "@/components/Meter";
import { Section } from "@/components/Section";
import { formatDuration, formatTokens, timeAgo } from "@/lib/format";
import type { DeveloperRow } from "@/lib/types";

export function DevelopersTable({ rows, index }: { rows: DeveloperRow[]; index?: string }) {
  return (
    <Section index={index} title="Developers" hint="usage per person">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Developer</th>
              <th className="num">Runs</th>
              <th className="num">Repos</th>
              <th className="num">Avg wall</th>
              <th className="num">Tokens</th>
              <th className="meter-col">Clean</th>
              <th className="num hide-sm">Last seen</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr className="empty-row">
                <td colSpan={7}>No turns in this window.</td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.user}>
                  <td>
                    <div className="cell-stack">
                      <span className="cell-main">{r.user}</span>
                      {r.topSkill ? (
                        <span className="cell-sub">top skill · {r.topSkill}</span>
                      ) : null}
                    </div>
                  </td>
                  <td className="num">{r.runs}</td>
                  <td className="num">{r.repos}</td>
                  <td className="num">{formatDuration(r.avgWallMs)}</td>
                  <td className="num">{formatTokens(r.tokens)}</td>
                  <td className="meter-col">
                    <Meter value={r.cleanPct} />
                  </td>
                  <td className="num hide-sm dim">{timeAgo(r.lastSeen)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
