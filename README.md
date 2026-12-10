# Linengrass Telemetry

Cloud ingest + dashboard for agent turns shipped by `scripts/telemetry_hook.py`.

```
Local harnesses (Antigravity / Claude Code / Codex)
  │  POST /api/telemetry
  ▼
Next.js ingest API  ──▶  Postgres (agent_runs)  ──▶  Dashboard (this app)
```

One row per agent turn: who ran it, which skills were loaded, wall time, tokens,
tool calls and how the turn ended.

## Stack

- **Next.js 16** (App Router, React 19, TypeScript) for both the ingest API and the dashboard
- **Postgres** via `pg` — works with Supabase, Neon, RDS or a local database
- No UI framework: hand-written CSS, no chart library

## Quickstart

```bash
cp .env.example .env.local     # then paste your DATABASE_URL
npm install
npm run migrate               # creates agent_runs + indexes
npm run dev                   # http://localhost:3000
```

Optional demo data (never run this against production):

```bash
npm run seed                  # ~600 sample turns over the last 30 days
npm run seed -- --reset       # truncate first, then seed
```

## Pointing the hook at this app

`telemetry_hook.py` POSTs to `LG_TELEMETRY_URL` and does not send custom headers,
so if `TELEMETRY_API_KEY` is set, embed the key in the URL:

```bash
export LG_TELEMETRY_URL="https://your-app.example.com/api/telemetry?key=YOUR_SECRET"
```

If `TELEMETRY_API_KEY` is unset, ingest accepts any POST. Other clients can send
the key as `x-api-key` or `Authorization: Bearer ...` instead.

## Ingest API

`POST /api/telemetry` validates and normalizes the hook payload, inserts the
turn, and returns `202 Accepted`. Re-sending the same turn is safe: when the
payload carries `event_id` (or an `x-event-id` header), a partial unique index
on `event_id` makes the insert a no-op and the response is
`{ "ok": true, "duplicate": true }` with no second row. Payloads without an
`event_id` (old hooks) still insert normally with a NULL `event_id`.

Timestamps are stored as UTC; the dashboard converts them to each viewer's
local timezone (with seconds and zone name) and shows a turn as
start → end, using `turn_start_timestamp` when present and
`timestamp − wall_time_ms` otherwise. Session headers report the session span
(first turn start → last active), the sum of turn wall times, and the time
between turns separately; turns with unknown wall time are counted, not
silently treated as zero. Per-turn tokens/tool calls are summed, while
cumulative `session_*` totals are read from the latest record only.

Accepted shape (all fields optional except the body being a JSON object):

```json
{
  "event_id": "9f1c…-stable-per-turn-id",
  "timestamp": "2026-12-10T07:43:02.877Z",
  "turn_start_timestamp": "2026-12-10T07:43:01.588Z",
  "timezone_offset_minutes": 330,
  "user": "akshith",
  "user_email": "akshith@linengrass.dev",
  "os_user": "akshith",
  "harness": "antigravity",
  "conversation_id": "0f3c...",
  "repo": "Linengrass-Skills",
  "cwd": "/Users/akshith/LG/Linengrass-Skills",
  "model_configured": "gemini-3-pro",
  "models_used": ["gemini-3-pro"],
  "skills_used": ["understand", "implement"],
  "wall_time_ms": 18420,
  "turn_tokens": { "input": 12000, "cache_read": 8000, "output": 900 },
  "session_tokens": { "input": 64000, "cache_read": 51000, "output": 4200 },
  "turn_tool_calls": 6,
  "session_tool_calls": 22,
  "termination_reason": "NO_TOOL_CALL",
  "prompt_preview": "Add cache-hit ratio to the harness table",
  "assistant_response": "Added the cache-hit ratio column to the harness table..."
}
```

`GET /api/telemetry` returns a small health check.

### Full prompt and answer (object storage)

The hook ships the **full** user prompt (`prompt_preview`) and the full assistant
answer. The ingest uploads both to object storage
(`prompts/<conversation>/<ts>-<uuid>.txt` and `answers/<conversation>/<ts>-<uuid>.txt`)
and keeps only a short preview in Postgres plus the object key
(`prompt_key`, `assistant_response_key`). The session timeline and the AI review
read the full text back from storage. Nothing is cut at ingest: the only cap is
a 200k-character abuse guard per field.

Uploads need Neon's S3 credentials (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
`AWS_ENDPOINT_URL_S3`, optional `NEON_STORAGE_BUCKET`). Without them the ingest
still works and keeps a longer (20k) copy of the text in the row instead.

## Dashboard

- **Skill leaderboard** — runs, avg wall time, avg tokens, avg tool calls and clean rate per skill
- **Harness comparison** — Antigravity vs Claude Code vs Codex, including cache-hit ratio
- **Developer & repo breakdown** — usage per person, top skill, per-repo activity
- **Slowest turns** — wall time, tokens, prompt preview and conversation id
- **Live feed** — the latest 50 turns, refreshed every 30s

Filters (window, developer, repo, harness) live in the URL, so views are shareable.

## AI session review

Every row in the sessions table (and every session detail page) has an
**Analyze** button. It reads the stored transcript, sends a compact digest to
OpenCode inference, and renders a post-mortem:

| Section | What it answers |
| --- | --- |
| Outcome | shipped / partial / failed, in one line |
| Requirements | did it match the exact requirements? verdict (exact / mostly / partial / mismatch) + per-requirement met / partial / missed checklist with evidence |
| Human handling | how much babysitting was needed? level (none → takeover), steering turns out of follow-ups, corrections and clarifications |
| Human interventions | when a human sat with the agent, what did they actually tell it — per turn: what they said, why they had to say it, and what changed |
| Done | completed plan items and files touched |
| Missing | what was missed, categorized (missed-requirement, wrong-approach, no-verification, …) with severity, evidence turn, and root cause per miss |
| Pipeline tweaks | concrete prompt / skill / context / verification changes per error class to eradicate or prevent the miss next time |
| Cost | measured tokens and wall time, plus inferred corrections and retries |
| Score | requirements met / total (derived by code from the checklist), tests passed, corrections, and the formula |

The score's requirements counts are derived by code from the per-requirement
checklist, so the model cannot inflate them. Analyses stored before this
report format are upgraded on read (flat missing/why pairs become categorized
items); press **Re-analyze** on those sessions to get the per-turn
babysitting breakdown.

Setup:

```bash
# 1. Add the key to .env.local
OPENCODE_API_KEY=sk-...

# 2. Create the session_analyses table (idempotent)
npm run migrate

# 3. Restart the dev server
npm run dev
```

Defaults to `subq-savant-1.4-free` on the OpenCode Go inference endpoint. The
model is included with an OpenCode Go plan. Override with:

```bash
OPENCODE_ANALYZE_MODEL=subq-savant-1.4-free
OPENCODE_ANALYZE_MAX_TOKENS=8000
OPENCODE_ANALYZE_REASONING=low
OPENCODE_BASE_URL=https://opencode.ai/inference/go/openai/v1
# Pay-as-you-go Console key instead:
# OPENCODE_BASE_URL=https://opencode.ai/inference/openai/v1
```

Savant is a reasoning model: on long transcripts it can spend the whole output
budget thinking and return no report. The dashboard defaults to
`OPENCODE_ANALYZE_REASONING=low` and 8,000 output tokens. Set
`OPENCODE_ANALYZE_REASONING=minimal` or `none` if a session still times out.
The API only falls back to the Console endpoint when Go says the model or key
is not available, so a Go timeout or empty report is reported as such instead
of being masked by the free-tier limit.

The first click stores the analysis in `session_analyses`; later clicks reuse it
until you press **Re-analyze**. The API key stays server-side and is never sent
to the browser. The transcript digest itself is sent to OpenCode inference, so
apply the same data-handling rules you use for the selected model provider.

## Schema

`db/schema.sql` defines `agent_runs` with indexes on `created_at`, `user_name`,
`repo`, `harness`, `conversation_id` and a GIN index on `skills_used`.
Aggregations are computed per request in `lib/queries.ts`, so new views do not
need migrations.

`prompt_preview` / `assistant_response` hold short previews; the full text lives
in object storage and is referenced by `prompt_key` / `assistant_response_key`.
Run `npm run migrate` after pulling — the column adds are idempotent.

`session_analyses` stores the latest AI post-mortem per conversation.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dashboard + ingest API |
| `npm run build` / `npm start` | Production build / serve |
| `npm run migrate` | Apply `db/schema.sql` |
| `npm run seed` | Insert demo turns (`-- --reset` to truncate first) |
| `npm run dedupe` | List pre-`event_id` duplicate turns (dry run) |
| `npm run dedupe -- --delete` | Back up later duplicates to `backups/*.json`, then delete them |

## Deploy notes

- Any Node host works (Vercel, Fly, Render, a box). Set `DATABASE_URL` and,
  optionally, `TELEMETRY_API_KEY` in the environment.
- On serverless Postgres (Supabase/Neon) use the **pooler** connection string.
- Run `npm run migrate` once against the production database.
- The dashboard has no authentication of its own: keep it on an internal
  network, behind SSO, or add auth middleware before exposing it publicly.

## Layout

```
app/
  api/telemetry/route.ts   ingest endpoint
  api/sessions/[id]/analyze/route.ts
                           AI post-mortem endpoint
  page.tsx                 dashboard
  sessions/[id]/page.tsx   session timeline
  globals.css              design system
components/                dashboard sections
lib/
  db.ts                    pg pool
  queries.ts               aggregation SQL
  analysis.ts              transcript digest + OpenCode call
  analysis-store.ts        cached post-mortems
  telemetry.ts             payload normalization
  storage.ts               object storage for full prompts + answers
  format.ts                display helpers
db/schema.sql              database schema
scripts/migrate.mjs        schema runner
scripts/seed.mjs           demo data
```
