import { Section } from "@/components/Section";
import { SkillChips } from "@/components/SkillChips";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDateTime, formatDuration, formatTokens, timeAgo } from "@/lib/format";
import type { TurnRow } from "@/lib/types";

export function LiveFeed({ rows, index }: { rows: TurnRow[]; index?: string }) {
  return (
    <Section index={index} title="Live feed" hint="latest 50 turns">
      <div className="table-wrap">
        <table className="dense">
          <thead>
            <tr>
              <th>When</th>
              <th>Turn</th>
              <th>Skills</th>
              <th className="num">Wall</th>
              <th className="num">Tokens</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr className="empty-row">
                <td colSpan={6}>No turns in this window.</td>
              </tr>
            ) : (
              rows.map((t) => (
                <tr key={t.id}>
                  <td className="nowrap dim" title={formatDateTime(t.createdAt)}>
                    {timeAgo(t.createdAt)}
                  </td>
                  <td>
                    <div className="cell-stack">
                      <span className="cell-main">
                        {t.user} <span className="sep">·</span>{" "}
                        <span className="harness-tag">{t.harness}</span>{" "}
                        <span className="sep">·</span>{" "}
                        <span className="dim">{t.repo ?? "no repo"}</span>
                      </span>
                      {t.prompt ? (
                        <span className="cell-sub prompt" title={t.prompt}>
                          {t.prompt}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <SkillChips skills={t.skills} max={3} />
                  </td>
                  <td className="num">{formatDuration(t.wallTimeMs)}</td>
                  <td className="num">{formatTokens(t.tokens)}</td>
                  <td>
                    <StatusBadge reason={t.terminationReason} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
