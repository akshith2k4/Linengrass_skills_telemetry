import { getPool } from "@/lib/db";
import { readAnswer } from "@/lib/storage";
import type {
  FilterOptions,
  Filters,
  SessionRow,
  SessionTurn,
  Summary,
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
    clean: num(r.clean),
    canceled: num(r.canceled),
    errors: num(r.errors),
    untagged: num(r.untagged),
    lastSeen: toIso(r.last_seen),
  };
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
       turn_tool_calls, termination_reason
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
