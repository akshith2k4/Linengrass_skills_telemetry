# Linengrass Telemetry

Cloud ingest + dashboard for agent turns shipped by `scripts/telemetry_hook.py`.

```
Local harnesses (Antigravity / Claude Code / Codex)
  │  POST /api/telemetry
  ▼
Next.js ingest API  ──▶  Postgres (agent_runs)  ──▶  Dashboard (this app)
```

One row per agent turn: who ran it, which skills were loaded, wall time, tokens,
tool calls, cost and how the turn ended.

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

`POST /api/telemetry` validates and normalizes the hook payload, then returns
`202 Accepted` immediately; the insert happens after the response so a cold
database can never make the hook time out.

Accepted shape (all fields optional except the body being a JSON object):

```json
{
  "timestamp": "2026-12-07T13:33:00+00:00",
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

`estimated_cost_usd` is computed server-side from `lib/pricing.ts` (USD per 1M
tokens, first matching model wins). Update prices there, in one place.

`GET /api/telemetry` returns a small health check.

## Dashboard

- **Skill leaderboard** — runs, avg wall time, avg tokens, avg tool calls and clean rate per skill
- **Harness comparison** — Antigravity vs Claude Code vs Codex, including cache-hit ratio
- **Developer & repo breakdown** — usage per person, top skill, per-repo activity
- **Slowest turns** — wall time, tokens, prompt preview and conversation id
- **Live feed** — the latest 50 turns, refreshed every 30s

Filters (window, developer, repo, harness) live in the URL, so views are shareable.

## Schema

`db/schema.sql` defines `agent_runs` with indexes on `created_at`, `user_name`,
`repo`, `harness`, `conversation_id` and a GIN index on `skills_used`.
Aggregations are computed per request in `lib/queries.ts`, so new views do not
need migrations.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dashboard + ingest API |
| `npm run build` / `npm start` | Production build / serve |
| `npm run migrate` | Apply `db/schema.sql` |
| `npm run seed` | Insert demo turns (`-- --reset` to truncate first) |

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
  page.tsx                 dashboard
  globals.css              design system
components/                dashboard sections
lib/
  db.ts                    pg pool
  queries.ts               aggregation SQL
  telemetry.ts             payload normalization
  pricing.ts               model price table
  format.ts                display helpers
db/schema.sql              database schema
scripts/migrate.mjs        schema runner
scripts/seed.mjs           demo data
```
