import { getPool } from "@/lib/db";
import { readAnswer } from "@/lib/storage";
import type {
  DashboardData,
  DayCount,
  DeveloperRow,
  FilterOptions,
  Filters,
  HarnessRow,
  RepoRow,
  SessionRow,
  SessionTurn,
  SkillRow,
  Summary,
  TurnRow,
} from "@/lib/types";

type Dateish = Date | string;

function toIso(value: Dateish | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function num(value: unknown): number {
  return numOrNull(value) ?? 0;
}

function filterClause(filters: Filters, alias = ""): { sql: string; params: unknown[] } {
  const col = (name: string) => `${alias}${name}`;
  const params: unknown[] = [filters.days];
  const clauses = [`${col("created_at")} >= now() - ($1::int * interval '1 day')`];
  if (filters.user) {
    params.push(filters.user);
    clauses.push(`${col("user_name")} = $${params.length}`);
  }
  if (filters.repo) {
    params.push(filters.repo);
    clauses.push(`${col("repo")} = $${params.length}`);
  }
  if (filters.harness) {
    params.push(filters.harness);
    clauses.push(`${col("harness")} = $${params.length}`);
  }
  return { sql: clauses.join(" AND "), params };
}

export async function getSummary(filters: Filters): Promise<Summary> {
  const { sql, params } = filterClause(filters);
  const { rows } = await getPool().query(
    `SELECT
       count(*)::int AS runs,
       count(DISTINCT conversation_id)::int AS sessions,
       count(DISTINCT user_name)::int AS users,
       count(DISTINCT repo)::int AS repos,
       avg(wall_time_ms)::float8 AS avg_wall_ms,
       coalesce(sum(turn_input_tokens + turn_cache_tokens + turn_output_tokens), 0)::float8 AS turn_tokens,
       avg(turn_input_tokens + turn_cache_tokens + turn_output_tokens)::float8 AS avg_turn_tokens,
       coalesce(sum(turn_input_tokens), 0)::float8 AS input_tokens,
       coalesce(sum(turn_cache_tokens), 0)::float8 AS cache_tokens,
       coalesce(sum(turn_output_tokens), 0)::float8 AS output_tokens,
       coalesce(sum(estimated_cost_usd), 0)::float8 AS cost,
       count(estimated_cost_usd)::int AS priced_runs,
       count(*) FILTER (WHERE termination_reason = 'NO_TOOL_CALL')::int AS clean,
       count(*) FILTER (WHERE termination_reason = 'USER_CANCELED')::int AS canceled,
       count(*) FILTER (WHERE termination_reason = 'ERROR')::int AS errors,
       count(*) FILTER (WHERE cardinality(skills_used) = 0)::int AS untagged,
       max(created_at) AS last_seen
     FROM agent_runs
     WHERE ${sql}`,
    params,
  );
  const r = rows[0] ?? {};
  return {
    runs: num(r.runs),
    sessions: num(r.sessions),
    users: num(r.users),
    repos: num(r.repos),
    avgWallMs: numOrNull(r.avg_wall_ms),
    turnTokens: num(r.turn_tokens),
    avgTurnTokens: numOrNull(r.avg_turn_tokens),
    inputTokens: num(r.input_tokens),
    cacheTokens: num(r.cache_tokens),
    outputTokens: num(r.output_tokens),
    cost: num(r.cost),
    pricedRuns: num(r.priced_runs),
    clean: num(r.clean),
    canceled: num(r.canceled),
    errors: num(r.errors),
    untagged: num(r.untagged),
    lastSeen: toIso(r.last_seen),
  };
}

async function getDaily(filters: Filters): Promise<DayCount[]> {
  const { sql, params } = filterClause(filters);
  const { rows } = await getPool().query<{ day: string; runs: number }>(
    `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, count(*)::int AS runs
     FROM agent_runs
     WHERE ${sql}
     GROUP BY 1
     ORDER BY 1`,
    params,
  );
  const byDay = new Map(rows.map((r) => [r.day, num(r.runs)]));
  const out: DayCount[] = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  for (let i = filters.days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    out.push({ day: key, runs: byDay.get(key) ?? 0 });
  }
  return out;
}

async function getSkills(filters: Filters): Promise<SkillRow[]> {
  const { sql, params } = filterClause(filters, "r.");
  const { rows } = await getPool().query(
    `SELECT
       s.skill,
       count(*)::int AS runs,
       avg(r.wall_time_ms)::float8 AS avg_wall_ms,
       avg(r.turn_input_tokens + r.turn_cache_tokens + r.turn_output_tokens)::float8 AS avg_tokens,
       avg(r.turn_tool_calls)::float8 AS avg_tools,
       (count(*) FILTER (WHERE r.termination_reason = 'NO_TOOL_CALL')::float8 / count(*) * 100) AS clean_pct,
       max(r.created_at) AS last_seen
     FROM agent_runs r
     CROSS JOIN LATERAL unnest(r.skills_used) AS s(skill)
     WHERE ${sql}
     GROUP BY s.skill
     ORDER BY runs DESC, s.skill ASC`,
    params,
  );
  return rows.map((r) => ({
    skill: String(r.skill),
    runs: num(r.runs),
    avgWallMs: numOrNull(r.avg_wall_ms),
    avgTokens: numOrNull(r.avg_tokens),
    avgTools: numOrNull(r.avg_tools),
    cleanPct: num(r.clean_pct),
    lastSeen: toIso(r.last_seen),
  }));
}

async function getHarnesses(filters: Filters): Promise<HarnessRow[]> {
  const { sql, params } = filterClause(filters);
  const { rows } = await getPool().query(
    `SELECT
       harness,
       count(*)::int AS runs,
       count(DISTINCT user_name)::int AS users,
       avg(wall_time_ms)::float8 AS avg_wall_ms,
       avg(turn_input_tokens + turn_cache_tokens + turn_output_tokens)::float8 AS avg_tokens,
       coalesce(sum(turn_input_tokens), 0)::float8 AS input_tokens,
       coalesce(sum(turn_cache_tokens), 0)::float8 AS cache_tokens,
       coalesce(sum(turn_output_tokens), 0)::float8 AS output_tokens,
       (count(*) FILTER (WHERE termination_reason = 'NO_TOOL_CALL')::float8 / count(*) * 100) AS clean_pct
     FROM agent_runs
     WHERE ${sql}
     GROUP BY harness
     ORDER BY runs DESC`,
    params,
  );
  return rows.map((r) => ({
    harness: String(r.harness),
    runs: num(r.runs),
    users: num(r.users),
    avgWallMs: numOrNull(r.avg_wall_ms),
    avgTokens: numOrNull(r.avg_tokens),
    inputTokens: num(r.input_tokens),
    cacheTokens: num(r.cache_tokens),
    outputTokens: num(r.output_tokens),
    cleanPct: num(r.clean_pct),
  }));
}

async function getTopSkills(filters: Filters): Promise<Map<string, string>> {
  const { sql, params } = filterClause(filters, "r.");
  const { rows } = await getPool().query<{ user_name: string; skill: string; cnt: number }>(
    `SELECT r.user_name, s.skill, count(*)::int AS cnt
     FROM agent_runs r
     CROSS JOIN LATERAL unnest(r.skills_used) AS s(skill)
     WHERE ${sql}
     GROUP BY 1, 2
     ORDER BY r.user_name, cnt DESC`,
    params,
  );
  const top = new Map<string, string>();
  for (const row of rows) {
    if (!top.has(row.user_name)) top.set(row.user_name, row.skill);
  }
  return top;
}

async function getDevelopers(filters: Filters): Promise<DeveloperRow[]> {
  const { sql, params } = filterClause(filters);
  const [result, topSkills] = await Promise.all([
    getPool().query(
      `SELECT
         user_name,
         count(*)::int AS runs,
         count(DISTINCT repo)::int AS repos,
         avg(wall_time_ms)::float8 AS avg_wall_ms,
         coalesce(sum(turn_input_tokens + turn_cache_tokens + turn_output_tokens), 0)::float8 AS tokens,
         (count(*) FILTER (WHERE termination_reason = 'NO_TOOL_CALL')::float8 / count(*) * 100) AS clean_pct,
         max(created_at) AS last_seen
       FROM agent_runs
       WHERE ${sql}
       GROUP BY user_name
       ORDER BY runs DESC
       LIMIT 25`,
      params,
    ),
    getTopSkills(filters),
  ]);
  return result.rows.map((r) => ({
    user: String(r.user_name),
    runs: num(r.runs),
    repos: num(r.repos),
    avgWallMs: numOrNull(r.avg_wall_ms),
    tokens: num(r.tokens),
    cleanPct: num(r.clean_pct),
    lastSeen: toIso(r.last_seen),
    topSkill: topSkills.get(String(r.user_name)) ?? null,
  }));
}

async function getRepos(filters: Filters): Promise<RepoRow[]> {
  const { sql, params } = filterClause(filters);
  const { rows } = await getPool().query(
    `SELECT
       coalesce(repo, '(no repo)') AS repo_name,
       count(*)::int AS runs,
       count(DISTINCT user_name)::int AS users,
       avg(wall_time_ms)::float8 AS avg_wall_ms,
       coalesce(sum(turn_input_tokens + turn_cache_tokens + turn_output_tokens), 0)::float8 AS tokens,
       (count(*) FILTER (WHERE termination_reason = 'NO_TOOL_CALL')::float8 / count(*) * 100) AS clean_pct,
       max(created_at) AS last_seen
     FROM agent_runs
     WHERE ${sql}
     GROUP BY repo
     ORDER BY runs DESC
     LIMIT 25`,
    params,
  );
  return rows.map((r) => ({
    repo: String(r.repo_name),
    runs: num(r.runs),
    users: num(r.users),
    avgWallMs: numOrNull(r.avg_wall_ms),
    tokens: num(r.tokens),
    cleanPct: num(r.clean_pct),
    lastSeen: toIso(r.last_seen),
  }));
}

const TURN_COLUMNS = `id, created_at, user_name, harness, repo, skills_used AS skills, wall_time_ms,
  (turn_input_tokens + turn_cache_tokens + turn_output_tokens)::float8 AS tokens,
  turn_tool_calls AS tool_calls, prompt_preview AS prompt, conversation_id, termination_reason`;

function mapTurn(r: Record<string, unknown>): TurnRow {
  return {
    id: String(r.id),
    createdAt: toIso(r.created_at as Dateish) ?? new Date(0).toISOString(),
    user: String(r.user_name),
    harness: String(r.harness),
    repo: (r.repo as string | null) ?? null,
    skills: Array.isArray(r.skills) ? (r.skills as string[]) : [],
    wallTimeMs: numOrNull(r.wall_time_ms),
    tokens: num(r.tokens),
    toolCalls: num(r.tool_calls),
    prompt: (r.prompt as string | null) ?? null,
    conversationId: String(r.conversation_id),
    terminationReason: (r.termination_reason as string | null) ?? null,
  };
}

async function getSlowest(filters: Filters): Promise<TurnRow[]> {
  const { sql, params } = filterClause(filters);
  const { rows } = await getPool().query(
    `SELECT ${TURN_COLUMNS}
     FROM agent_runs
     WHERE ${sql} AND wall_time_ms IS NOT NULL
     ORDER BY wall_time_ms DESC
     LIMIT 8`,
    params,
  );
  return rows.map(mapTurn);
}

async function getLatest(filters: Filters): Promise<TurnRow[]> {
  const { sql, params } = filterClause(filters);
  const { rows } = await getPool().query(
    `SELECT ${TURN_COLUMNS}
     FROM agent_runs
     WHERE ${sql}
     ORDER BY created_at DESC
     LIMIT 50`,
    params,
  );
  return rows.map(mapTurn);
}

export async function getSessions(filters: Filters): Promise<SessionRow[]> {
  const { sql, params } = filterClause(filters);
  const { rows } = await getPool().query(
    `WITH filtered AS (
       SELECT * FROM agent_runs WHERE ${sql}
     ),
     sessions AS (
       SELECT
         conversation_id,
         (array_agg(user_name ORDER BY created_at DESC))[1] AS user_name,
         (array_agg(repo ORDER BY created_at DESC))[1] AS repo,
         (array_agg(harness ORDER BY created_at DESC))[1] AS harness,
         (array_agg(prompt_preview ORDER BY created_at ASC)
            FILTER (WHERE prompt_preview IS NOT NULL))[1] AS first_prompt,
         (array_agg(termination_reason ORDER BY created_at DESC)
            FILTER (WHERE termination_reason IS NOT NULL))[1] AS last_status,
         count(*)::int AS turn_count,
         sum(wall_time_ms)::float8 AS total_wall_ms,
         sum(turn_input_tokens + turn_cache_tokens + turn_output_tokens)::float8 AS total_tokens,
         sum(estimated_cost_usd)::float8 AS total_cost,
         min(created_at) AS started_at,
         max(created_at) AS last_active_at
       FROM filtered
       GROUP BY conversation_id
     ),
     skills AS (
       SELECT f.conversation_id, array_agg(DISTINCT s.skill) AS skills
       FROM filtered f
       CROSS JOIN LATERAL unnest(f.skills_used) AS s(skill)
       GROUP BY 1
     ),
     models AS (
       SELECT f.conversation_id, array_agg(DISTINCT m.model) AS models
       FROM filtered f
       CROSS JOIN LATERAL unnest(f.models_used) AS m(model)
       GROUP BY 1
     )
     SELECT
       s.conversation_id,
       s.user_name,
       s.repo,
       s.harness,
       coalesce(mo.models, '{}'::text[]) AS models_used,
       coalesce(sk.skills, '{}'::text[]) AS skills_used,
       s.turn_count,
       s.total_wall_ms,
       s.total_tokens,
       s.total_cost,
       s.first_prompt,
       s.last_status,
       s.started_at,
       s.last_active_at
     FROM sessions s
     LEFT JOIN skills sk USING (conversation_id)
     LEFT JOIN models mo USING (conversation_id)
     ORDER BY s.last_active_at DESC, s.conversation_id
     LIMIT 100`,
    params,
  );
  return rows.map((r) => ({
    conversationId: String(r.conversation_id),
    userName: String(r.user_name),
    repo: (r.repo as string | null) ?? null,
    harness: String(r.harness),
    modelsUsed: Array.isArray(r.models_used) ? (r.models_used as string[]) : [],
    skillsUsed: Array.isArray(r.skills_used) ? (r.skills_used as string[]) : [],
    turnCount: num(r.turn_count),
    totalWallMs: numOrNull(r.total_wall_ms),
    totalTokens: num(r.total_tokens),
    totalCost: numOrNull(r.total_cost),
    firstPrompt: (r.first_prompt as string | null) ?? null,
    lastStatus: (r.last_status as string | null) ?? null,
    startedAt: toIso(r.started_at) ?? new Date(0).toISOString(),
    lastActiveAt: toIso(r.last_active_at) ?? new Date(0).toISOString(),
  }));
}

export async function getSessionTurns(conversationId: string): Promise<SessionTurn[]> {
  const { rows } = await getPool().query(
    `SELECT
       id, created_at, user_name, harness, repo, prompt_preview, assistant_response,
       assistant_response_key, skills_used, models_used,
       wall_time_ms, turn_input_tokens, turn_cache_tokens, turn_output_tokens,
       turn_tool_calls, termination_reason, estimated_cost_usd
     FROM agent_runs
     WHERE conversation_id = $1
     ORDER BY created_at ASC, id ASC`,
    [conversationId],
  );
  const turns = rows.map((r) => {
    const inputTokens = num(r.turn_input_tokens);
    const cacheTokens = num(r.turn_cache_tokens);
    const outputTokens = num(r.turn_output_tokens);
    return {
      id: String(r.id),
      createdAt: toIso(r.created_at) ?? new Date(0).toISOString(),
      user: String(r.user_name),
      harness: String(r.harness),
      repo: (r.repo as string | null) ?? null,
      prompt: (r.prompt_preview as string | null) ?? null,
      assistantResponse: (r.assistant_response as string | null) ?? null,
      skills: Array.isArray(r.skills_used) ? (r.skills_used as string[]) : [],
      models: Array.isArray(r.models_used) ? (r.models_used as string[]) : [],
      wallTimeMs: numOrNull(r.wall_time_ms),
      inputTokens,
      cacheTokens,
      outputTokens,
      totalTokens: inputTokens + cacheTokens + outputTokens,
      toolCalls: num(r.turn_tool_calls),
      terminationReason: (r.termination_reason as string | null) ?? null,
      costUsd: numOrNull(r.estimated_cost_usd),
    };
  });

  // The row only holds a preview; the full answer lives in object storage.
  await Promise.all(
    turns.map(async (turn, i) => {
      const key = rows[i].assistant_response_key;
      if (typeof key === "string" && key) {
        const full = await readAnswer(key);
        if (full) turn.assistantResponse = full;
      }
    }),
  );

  return turns;
}

export async function getFilterOptions(): Promise<FilterOptions> {
  const pool = getPool();
  const [users, repos, harnesses] = await Promise.all([
    pool.query<{ user_name: string }>(
      `SELECT DISTINCT user_name FROM agent_runs ORDER BY user_name LIMIT 500`,
    ),
    pool.query<{ repo: string }>(
      `SELECT DISTINCT repo FROM agent_runs WHERE repo IS NOT NULL AND repo <> '' ORDER BY repo LIMIT 500`,
    ),
    pool.query<{ harness: string }>(
      `SELECT DISTINCT harness FROM agent_runs ORDER BY harness LIMIT 100`,
    ),
  ]);
  return {
    users: users.rows.map((r) => r.user_name),
    repos: repos.rows.map((r) => r.repo),
    harnesses: harnesses.rows.map((r) => r.harness),
  };
}

export async function getDashboardData(filters: Filters): Promise<DashboardData> {
  const [
    summary,
    daily,
    skills,
    harnesses,
    developers,
    repos,
    slowest,
    latest,
  ] = await Promise.all([
    getSummary(filters),
    getDaily(filters),
    getSkills(filters),
    getHarnesses(filters),
    getDevelopers(filters),
    getRepos(filters),
    getSlowest(filters),
    getLatest(filters),
  ]);
  return { summary, daily, skills, harnesses, developers, repos, slowest, latest };
}
