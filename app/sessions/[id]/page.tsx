import Link from "next/link";
import { AnalyzeSessionButton } from "@/components/AnalyzeSessionButton";
import { SkillChips } from "@/components/SkillChips";
import { StatCard } from "@/components/StatCard";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDateTime, formatDuration, formatTokens, shortId } from "@/lib/format";
import { getSessionTurns } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function SessionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const turns = await getSessionTurns(id);

  if (turns.length === 0) {
    return (
      <main className="shell main">
        <div className="page-head">
          <div className="page-head-copy">
            <Link className="back-link" href="/">
              ← All sessions
            </Link>
            <h1>Session not found</h1>
            <p className="subtitle">
              No turns recorded for <span className="mono">{shortId(id, 24)}</span>.
            </p>
          </div>
        </div>
      </main>
    );
  }

  const first = turns[0];
  const last = turns[turns.length - 1];
  const skills = [...new Set(turns.flatMap((t) => t.skills))];
  const models = [...new Set(turns.flatMap((t) => t.models))];
  const totalWallMs = turns.reduce((acc, t) => acc + (t.wallTimeMs ?? 0), 0);
  const hasWall = turns.some((t) => t.wallTimeMs != null);
  const totalInput = turns.reduce((acc, t) => acc + t.inputTokens, 0);
  const totalCache = turns.reduce((acc, t) => acc + t.cacheTokens, 0);
  const totalOutput = turns.reduce((acc, t) => acc + t.outputTokens, 0);
  const totalTokens = totalInput + totalCache + totalOutput;
  const totalTools = turns.reduce((acc, t) => acc + t.toolCalls, 0);

  return (
    <main className="shell main">
      <div className="session-head">
        <Link className="back-link" href="/">
          ← All sessions
        </Link>
        <div className="eyebrow session-eyebrow">Session / {shortId(id, 12)}</div>
        <h1 className="session-title">{first.prompt || "Untitled session"}</h1>
        <div className="session-meta">
          <span className="session-user">{first.user}</span>
          <span className="sep">·</span>
          <span>{first.repo ?? "no repo"}</span>
          <span className="sep">·</span>
          <span className="harness-tag">{first.harness}</span>
          {models.map((model) => (
            <span key={model} className="chip">
              {model}
            </span>
          ))}
        </div>
        <div className="session-skills">
          <span className="meta-label">Skills</span>
          <SkillChips skills={skills} max={12} />
        </div>
        <div className="session-window">
          Started {formatDateTime(first.createdAt)} · last active {formatDateTime(last.createdAt)}
        </div>
        <div className="session-actions">
          <AnalyzeSessionButton conversationId={id} turnCount={turns.length} variant="header" />
        </div>
      </div>

      <section className="kpis kpis-3">
        <StatCard label="Turns" value={String(turns.length)} sub={`${totalTools} tool calls`} />
        <StatCard
          label="Wall time"
          value={hasWall ? formatDuration(totalWallMs) : "–"}
          sub="sum of all turns"
        />
        <StatCard
          label="Tokens"
          value={formatTokens(totalTokens)}
          sub={`${formatTokens(totalInput)} in · ${formatTokens(totalCache)} cache · ${formatTokens(totalOutput)} out`}
        />
      </section>

      <section className="panel">
        <div className="panel-head">
          <div className="panel-title">
            <span className="panel-index">01</span>
            <h2>Turn timeline</h2>
          </div>
          <span className="panel-hint">{turns.length} turns · oldest first</span>
        </div>
        <ol className="timeline">
          {turns.map((t, i) => (
            <li key={t.id} className="timeline-item">
              <div className="timeline-rail">
                <span className="timeline-dot" />
              </div>
              <div className="timeline-body">
                <div className="timeline-top">
                  <span className="timeline-turn">Turn {String(i + 1).padStart(2, "0")}</span>
                  <span className="timeline-time">{formatDateTime(t.createdAt)}</span>
                  <StatusBadge reason={t.terminationReason} />
                </div>
                <div className="timeline-prompt">
                  {t.prompt || <span className="dim">No prompt captured</span>}
                </div>
                {t.assistantResponse ? (
                  <div className="timeline-response">{t.assistantResponse}</div>
                ) : null}
                <div className="timeline-skills">
                  <SkillChips skills={t.skills} max={8} />
                  {t.models.length ? (
                    <span className="chips">
                      {t.models.map((model) => (
                        <span key={model} className="chip">
                          {model}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </div>
                <div className="timeline-metrics">
                  <span>
                    <span className="metric-label">wall</span>
                    {formatDuration(t.wallTimeMs)}
                  </span>
                  <span>
                    <span className="metric-label">in</span>
                    {formatTokens(t.inputTokens)}
                  </span>
                  <span>
                    <span className="metric-label">cache</span>
                    {formatTokens(t.cacheTokens)}
                  </span>
                  <span>
                    <span className="metric-label">out</span>
                    {formatTokens(t.outputTokens)}
                  </span>
                  <span>
                    <span className="metric-label">tools</span>
                    {t.toolCalls}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
