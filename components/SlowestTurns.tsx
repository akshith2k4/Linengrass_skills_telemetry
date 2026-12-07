import { Section } from "@/components/Section";
import { SkillChips } from "@/components/SkillChips";
import { formatDuration, formatTokens, shortId } from "@/lib/format";
import type { TurnRow } from "@/lib/types";

export function SlowestTurns({ rows, index }: { rows: TurnRow[]; index?: string }) {
  return (
    <Section index={index} title="Slowest turns" hint="by wall time">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="rank-col">#</th>
              <th className="num">Wall</th>
              <th className="num">Tokens</th>
              <th>Turn</th>
              <th>Skills</th>
              <th className="prompt-col">Prompt</th>
              <th className="hide-sm">Conversation</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr className="empty-row">
                <td colSpan={7}>No timed turns in this window.</td>
              </tr>
            ) : (
              rows.map((t, i) => (
                <tr key={t.id}>
                  <td className="rank-col dim">{String(i + 1).padStart(2, "0")}</td>
                  <td className="num">{formatDuration(t.wallTimeMs)}</td>
                  <td className="num">{formatTokens(t.tokens)}</td>
                  <td>
                    <div className="cell-stack">
                      <span className="cell-main">{t.user}</span>
                      <span className="cell-sub">
                        {t.harness} · {t.repo ?? "no repo"}
                      </span>
                    </div>
                  </td>
                  <td>
                    <SkillChips skills={t.skills} max={2} />
                  </td>
                  <td className="prompt-col">
                    <span className="prompt" title={t.prompt ?? undefined}>
                      {t.prompt || <span className="dim">No prompt captured</span>}
                    </span>
                  </td>
                  <td className="hide-sm mono dim" title={t.conversationId}>
                    {shortId(t.conversationId)}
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
