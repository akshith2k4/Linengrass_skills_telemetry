import Link from "next/link";
import { AnalyzeSessionButton } from "@/components/AnalyzeSessionButton";
import { Section } from "@/components/Section";
import { SkillChips } from "@/components/SkillChips";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDuration, formatTokens, shortId, timeAgo } from "@/lib/format";
import type { SessionRow } from "@/lib/types";

const COLUMNS = 11;

export function SessionsTable({ rows, index }: { rows: SessionRow[]; index?: string }) {
  return (
    <Section index={index} title="Sessions" hint={`${rows.length} most recent`}>
      <div className="table-wrap">
        <table className="sessions-table">
          <thead>
            <tr>
              <th>Session</th>
              <th>Developer</th>
              <th className="hide-sm">Repo</th>
              <th className="hide-md">Harness</th>
              <th className="hide-md">Skills</th>
              <th className="num">Turns</th>
              <th className="num" title="Sum of turn wall times (excludes gaps between turns)">
                Wall (sum)
              </th>
              <th className="num hide-sm">Tokens</th>
              <th>Status</th>
              <th className="num hide-sm">Last active</th>
              <th className="ai-col">AI</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr className="empty-row">
                <td colSpan={COLUMNS}>No sessions in this window.</td>
              </tr>
            ) : (
              rows.map((s) => (
                <tr key={s.conversationId} className="session-row">
                  <td className="session-cell">
                    <Link
                      href={`/sessions/${encodeURIComponent(s.conversationId)}`}
                      className="row-link"
                    >
                      <span className="cell-main clamp-1">
                        {s.firstPrompt || "Untitled session"}
                      </span>
                      <span className="cell-sub">{shortId(s.conversationId, 12)}</span>
                    </Link>
                  </td>
                  <td className="nowrap">{s.userName}</td>
                  <td className="hide-sm mono">{s.repo ?? <span className="dim">–</span>}</td>
                  <td className="hide-md">
                    <span className="harness-tag">{s.harness}</span>
                  </td>
                  <td className="hide-md">
                    <SkillChips skills={s.skillsUsed} max={2} />
                  </td>
                  <td className="num">{s.turnCount}</td>
                  <td
                    className="num"
                    title={`Sum of turn wall times${
                      s.sessionSpanMs != null
                        ? ` · session span ${formatDuration(s.sessionSpanMs)}`
                        : ""
                    }`}
                  >
                    {formatDuration(s.totalWallMs)}
                    {(s.unknownWallTurns ?? 0) > 0 ? (
                      <span className="dim"> ({s.unknownWallTurns} unknown)</span>
                    ) : null}
                  </td>
                  <td className="num hide-sm">{formatTokens(s.totalTokens)}</td>
                  <td>
                    <StatusBadge reason={s.lastStatus} />
                  </td>
                  <td className="num hide-sm dim nowrap">{timeAgo(s.lastActiveAt)}</td>
                  <td className="ai-cell">
                    <AnalyzeSessionButton
                      conversationId={s.conversationId}
                      turnCount={s.turnCount}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {rows.length >= 100 ? (
        <div className="panel-foot">
          Showing the 100 most recent sessions. Narrow the filters to see more.
        </div>
      ) : null}
    </Section>
  );
}
