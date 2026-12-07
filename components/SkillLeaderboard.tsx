import { Meter } from "@/components/Meter";
import { Section } from "@/components/Section";
import { formatDuration, formatTokens, timeAgo } from "@/lib/format";
import type { SkillRow } from "@/lib/types";

export function SkillLeaderboard({
  rows,
  untagged,
  index,
}: {
  rows: SkillRow[];
  untagged: number;
  index?: string;
}) {
  return (
    <Section index={index} title="Skill leaderboard" hint="skill-tagged turns">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Skill</th>
              <th className="num">Runs</th>
              <th className="num">Avg wall</th>
              <th className="num">Avg tokens</th>
              <th className="num">Avg tools</th>
              <th className="meter-col">Clean rate</th>
              <th className="num hide-sm">Last seen</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr className="empty-row">
                <td colSpan={7}>No skill-tagged turns in this window.</td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.skill}>
                  <td>
                    <span className="chip">{r.skill}</span>
                  </td>
                  <td className="num">{r.runs}</td>
                  <td className="num">{formatDuration(r.avgWallMs)}</td>
                  <td className="num">{formatTokens(r.avgTokens)}</td>
                  <td className="num">{r.avgTools == null ? "–" : r.avgTools.toFixed(1)}</td>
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
      {untagged > 0 ? (
        <div className="panel-foot">
          {untagged} turn{untagged === 1 ? "" : "s"} had no skill tag and are excluded above.
        </div>
      ) : null}
    </Section>
  );
}
