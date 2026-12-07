import { AutoRefresh } from "@/components/AutoRefresh";
import { FilterBar } from "@/components/FilterBar";
import { SessionsTable } from "@/components/SessionsTable";
import { SetupNotice } from "@/components/SetupNotice";
import { StatCard } from "@/components/StatCard";
import { hasDatabase } from "@/lib/db";
import { parseFilters, type SearchParams } from "@/lib/filters";
import { formatCost, formatDuration, formatTokens, timeAgo } from "@/lib/format";
import { getFilterOptions, getSessions, getSummary } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SearchParams> | SearchParams;
}) {
  const sp = await searchParams;
  const filters = parseFilters(sp);

  if (!hasDatabase()) {
    return (
      <main className="shell main">
        <div className="page-head">
          <div className="page-head-copy">
            <div className="eyebrow">Observability / sessions</div>
            <h1>Sessions</h1>
            <p className="subtitle">
              Every agent conversation, newest first. Open one to see its turn-by-turn timeline.
            </p>
          </div>
        </div>
        <SetupNotice />
      </main>
    );
  }

  const [sessions, summary, options] = await Promise.all([
    getSessions(filters),
    getSummary(filters),
    getFilterOptions(),
  ]);

  return (
    <main className="shell main">
      <div className="page-head">
        <div className="page-head-copy">
          <div className="eyebrow">Observability / sessions</div>
          <h1>Sessions</h1>
          <p className="subtitle">
            Every agent conversation, newest first. Click a session for its turn-by-turn timeline.
            <span className="subtitle-meta">last turn {timeAgo(summary.lastSeen)}</span>
          </p>
        </div>
        <FilterBar filters={filters} options={options} />
      </div>

      <section className="kpis">
        <StatCard
          label="Sessions"
          value={summary.sessions.toLocaleString("en-US")}
          sub={`${filters.days}d window`}
        />
        <StatCard label="Turns" value={summary.runs.toLocaleString("en-US")} sub="agent turns" />
        <StatCard label="Developers" value={String(summary.users)} sub="distinct users" />
        <StatCard label="Avg turn" value={formatDuration(summary.avgWallMs)} sub="wall time" />
        <StatCard
          label="Turn tokens"
          value={formatTokens(summary.turnTokens)}
          sub={`${formatTokens(summary.avgTurnTokens)} avg / turn`}
        />
        <StatCard
          label="Est. spend"
          value={summary.pricedRuns > 0 ? formatCost(summary.cost) : "–"}
          sub={
            summary.pricedRuns > 0
              ? `${summary.pricedRuns} priced turns`
              : "no model pricing match"
          }
        />
      </section>

      <div className="stack">
        <SessionsTable rows={sessions} index="01" />
      </div>

      <AutoRefresh />
    </main>
  );
}
