import { ActivityChart } from "@/components/ActivityChart";
import { AutoRefresh } from "@/components/AutoRefresh";
import { DevelopersTable } from "@/components/DevelopersTable";
import { FilterBar } from "@/components/FilterBar";
import { HarnessTable } from "@/components/HarnessTable";
import { LiveFeed } from "@/components/LiveFeed";
import { OutcomePanel } from "@/components/OutcomePanel";
import { ReposTable } from "@/components/ReposTable";
import { SetupNotice } from "@/components/SetupNotice";
import { SkillLeaderboard } from "@/components/SkillLeaderboard";
import { SlowestTurns } from "@/components/SlowestTurns";
import { StatCard } from "@/components/StatCard";
import { hasDatabase } from "@/lib/db";
import {
  formatCost,
  formatDuration,
  formatPct,
  formatTokens,
  timeAgo,
} from "@/lib/format";
import { getDashboardData, getFilterOptions } from "@/lib/queries";
import type { Filters } from "@/lib/types";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parseFilters(sp: SearchParams): Filters {
  const rawDays = Number.parseInt(one(sp.days), 10);
  const days = Number.isFinite(rawDays) ? Math.min(365, Math.max(1, rawDays)) : 14;
  return {
    days,
    user: one(sp.user).slice(0, 200),
    repo: one(sp.repo).slice(0, 200),
    harness: one(sp.harness).slice(0, 100),
  };
}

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
            <div className="eyebrow">Observability / agent runs</div>
            <h1>Agent telemetry</h1>
            <p className="subtitle">
              Who used which skill, for how long, at what cost, and whether it finished cleanly.
            </p>
          </div>
        </div>
        <SetupNotice />
      </main>
    );
  }

  const [data, options] = await Promise.all([
    getDashboardData(filters),
    getFilterOptions(),
  ]);
  const { summary } = data;
  const cleanRate = summary.runs > 0 ? (summary.clean / summary.runs) * 100 : null;

  return (
    <main className="shell main">
      <div className="page-head">
        <div className="page-head-copy">
          <div className="eyebrow">Observability / agent runs</div>
          <h1>Agent telemetry</h1>
          <p className="subtitle">
            Who used which skill, for how long, at what cost, and whether it finished cleanly.
            <span className="subtitle-meta"> last turn {timeAgo(summary.lastSeen)}</span>
          </p>
        </div>
        <FilterBar filters={filters} options={options} />
      </div>

      <section className="kpis">
        <StatCard
          label="Turns"
          value={summary.runs.toLocaleString("en-US")}
          sub={`${summary.repos} repos · ${filters.days}d window`}
        />
        <StatCard label="Developers" value={String(summary.users)} sub="distinct users" />
        <StatCard
          label="Avg turn"
          value={formatDuration(summary.avgWallMs)}
          sub="wall time"
        />
        <StatCard
          label="Turn tokens"
          value={formatTokens(summary.turnTokens)}
          sub={`${formatTokens(summary.avgTurnTokens)} avg / turn`}
        />
        <StatCard
          label="Clean rate"
          value={cleanRate == null ? "–" : formatPct(cleanRate)}
          sub={`${summary.clean} clean · ${summary.canceled} canceled · ${summary.errors} errors`}
          accent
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
        <div className="grid-2 grid-charts">
          <ActivityChart days={data.daily} index="01" />
          <OutcomePanel summary={summary} index="02" />
        </div>

        <SkillLeaderboard rows={data.skills} untagged={summary.untagged} index="03" />
        <HarnessTable rows={data.harnesses} index="04" />

        <div className="grid-2">
          <DevelopersTable rows={data.developers} index="05" />
          <ReposTable rows={data.repos} index="06" />
        </div>

        <SlowestTurns rows={data.slowest} index="07" />
        <LiveFeed rows={data.latest} index="08" />
      </div>

      <AutoRefresh />
    </main>
  );
}
