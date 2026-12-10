-- Linengrass agent telemetry schema (Postgres / Supabase).
-- One row per agent turn, shipped by scripts/telemetry_hook.py.

CREATE TABLE IF NOT EXISTS agent_runs (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Who & where
  user_name           TEXT NOT NULL,
  user_email          TEXT,
  os_user             TEXT,
  harness             TEXT NOT NULL,          -- 'antigravity' | 'claude-code' | 'codex'
  repo                TEXT,
  cwd                 TEXT,
  conversation_id     TEXT NOT NULL,

  -- What ran
  model_configured    TEXT,
  models_used         TEXT[] NOT NULL DEFAULT '{}',
  skills_used         TEXT[] NOT NULL DEFAULT '{}',
  prompt_preview      TEXT,
  prompt_key          TEXT,                    -- object-storage key for the full prompt
  assistant_response  TEXT,
  assistant_response_key TEXT,

  -- Performance / timing (new hook: dedup key + real turn start, all UTC except offset)
  event_id            TEXT,
  turn_start_timestamp TIMESTAMPTZ,
  timezone_offset_minutes INTEGER,
  wall_time_ms        INTEGER,
  turn_input_tokens   BIGINT NOT NULL DEFAULT 0,
  turn_cache_tokens   BIGINT NOT NULL DEFAULT 0,
  turn_output_tokens  BIGINT NOT NULL DEFAULT 0,
  session_input_tokens  BIGINT NOT NULL DEFAULT 0,
  session_cache_tokens  BIGINT NOT NULL DEFAULT 0,
  session_output_tokens BIGINT NOT NULL DEFAULT 0,
  turn_tool_calls     INTEGER NOT NULL DEFAULT 0,
  session_tool_calls  INTEGER NOT NULL DEFAULT 0,

  -- Outcome
  termination_reason  TEXT                    -- 'NO_TOOL_CALL' | 'USER_CANCELED' | 'ERROR'
);

-- Existing databases predate the assistant answer columns; keep migrations idempotent.
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS assistant_response TEXT;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS assistant_response_key TEXT;
-- The full user prompt lives in object storage; the row keeps a short preview.
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS prompt_key TEXT;

-- Hook 1.0.2+: one event_id per turn. Retried POSTs must not create a second row;
-- the partial unique index ignores NULLs so old clients without event_id still insert.
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS event_id TEXT;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS turn_start_timestamp TIMESTAMPTZ;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS timezone_offset_minutes INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_runs_event_id
  ON agent_runs (event_id) WHERE event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_runs_created_at ON agent_runs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_runs_user       ON agent_runs (user_name);
CREATE INDEX IF NOT EXISTS idx_runs_repo       ON agent_runs (repo);
CREATE INDEX IF NOT EXISTS idx_runs_harness    ON agent_runs (harness);
CREATE INDEX IF NOT EXISTS idx_runs_conv       ON agent_runs (conversation_id);
CREATE INDEX IF NOT EXISTS idx_runs_skills     ON agent_runs USING GIN (skills_used);

-- Latest AI post-mortem per session, written by POST /api/sessions/[id]/analyze.
CREATE TABLE IF NOT EXISTS session_analyses (
  conversation_id TEXT PRIMARY KEY,
  model           TEXT NOT NULL,
  payload         JSONB NOT NULL,             -- { report, metrics }
  input_tokens    BIGINT NOT NULL DEFAULT 0,
  output_tokens   BIGINT NOT NULL DEFAULT 0,
  cost_usd        DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_session_analyses_created_at
  ON session_analyses (created_at DESC);
