import { Meter } from "@/components/Meter";
import { Section } from "@/components/Section";
import { formatDuration, formatTokens, timeAgo } from "@/lib/format";
import type { RepoRow } from "@/lib/types";

export function ReposTable({ rows, index }: { rows: RepoRow[]; index?: string }) {
  return (
    <Section index={index} title="Repositories" hint="where the work happened">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Repo</th>
              <th className="num">Runs</th>
              <th className="num">Devs</th>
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
                <tr key={r.repo}>
                  <td className="mono">{r.repo}</td>
                  <td className="num">{r.runs}</td>
                  <td className="num">{r.users}</td>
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
