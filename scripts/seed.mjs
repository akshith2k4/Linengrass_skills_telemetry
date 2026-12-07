#!/usr/bin/env node
// Inserts realistic demo turns so the dashboard has something to show
// before real hooks start shipping data.
//
// Usage: npm run seed              (append ~600 demo turns over the last 30 days)
//        npm run seed -- --reset  (TRUNCATE agent_runs first - destructive!)
//
// Do not point this at a production database.

import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import pg from "pg";

if (!process.env.DATABASE_URL) {
  for (const file of [".env.local", ".env"]) {
    try {
      loadEnvFile(file);
      break;
    } catch {
      // file not present; try the next one
    }
  }
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Missing DATABASE_URL. Set it in .env.local or the environment.");
  process.exit(1);
}

const reset = process.argv.includes("--reset");
const sslMode = (process.env.DATABASE_SSL || "").toLowerCase();
const ssl =
  sslMode === "disable" ? false : sslMode === "no-verify" ? { rejectUnauthorized: false } : undefined;

const USERS = [
  { name: "akshith", email: "akshith@linengrass.dev" },
  { name: "maya", email: "maya@linengrass.dev" },
  { name: "jonas", email: "jonas@linengrass.dev" },
  { name: "priya", email: "priya@linengrass.dev" },
  { name: "sam", email: "sam@linengrass.dev" },
];

const REPOS = ["Linengrass-Skills", "linengrass-web", "linengrass-api", "telemetry-cloud"];

const HARNESSES = [
  { name: "antigravity", weight: 5, models: ["gemini-3-pro", "claude-sonnet-4-5"] },
  { name: "claude-code", weight: 4, models: ["claude-sonnet-4-5", "claude-opus-4-1"] },
  { name: "codex", weight: 3, models: ["gpt-5-codex", "gpt-5"] },
];

const SKILLS = [
  ["understand", 6],
  ["plan", 5],
  ["implement", 8],
  ["verify", 5],
  ["code-review", 4],
  ["design-taste-frontend", 2],
  ["hallmark", 2],
];

const PROMPTS = [
  "Refactor the telemetry hook to batch events",
  "Why is the dashboard query slow on 90 days?",
  "Add cache-hit ratio to the harness table",
  "Review the ingest API for missing validation",
  "Build a skill leaderboard component",
  "Fix the Postgres pool leak in dev mode",
  "Plan the migration to the new agent_runs schema",
  "Verify the cost estimate against token counts",
  "Make the live feed auto-refresh every 30s",
  "Understand how skills are detected from transcripts",
  "Add filters for developer and repo",
  "Investigate the spike in canceled turns",
];

// Keep in sync with lib/pricing.ts (USD per 1M tokens).
const PRICES = [
  [/claude.*opus/i, 15, 1.5, 75],
  [/claude.*sonnet/i, 3, 0.3, 15],
  [/claude.*haiku/i, 0.8, 0.08, 4],
  [/gpt-5.*codex|codex/i, 1.25, 0.125, 10],
  [/gpt-5/i, 1.25, 0.125, 10],
  [/gemini.*flash/i, 0.3, 0.03, 2.5],
  [/gemini/i, 2, 0.2, 12],
];

function cost(model, input, cache, output) {
  const hit = PRICES.find(([re]) => re.test(model));
  if (!hit) return null;
  const [, pIn, pCache, pOut] = hit;
  return Math.round(
    ((input / 1e6) * pIn + (cache / 1e6) * pCache + (output / 1e6) * pOut) * 1e6,
  ) / 1e6;
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function pickWeighted(items) {
  const total = items.reduce((acc, [, w]) => acc + w, 0);
  let roll = Math.random() * total;
  for (const [item, w] of items) {
    roll -= w;
    if (roll <= 0) return item;
  }
  return items[0][0];
}

function pickHarness() {
  return pickWeighted(HARNESSES.map((h) => [h, h.weight]));
}

const SESSION_COUNT = 130;
const rows = [];

for (let s = 0; s < SESSION_COUNT; s++) {
  const user = USERS[randInt(0, USERS.length - 1)];
  const harness = pickHarness();
  const repo = REPOS[randInt(0, REPOS.length - 1)];
  const model = harness.models[randInt(0, harness.models.length - 1)];
  const conversationId = randomUUID();
  const sessionPrompt = PROMPTS[randInt(0, PROMPTS.length - 1)];

  // Spread sessions over 30 days, slightly biased toward recent turns.
  const startedAt =
    Date.now() - Math.pow(Math.random(), 1.35) * 30 * 86_400_000 - randInt(0, 86_400) * 1000;
  const turnCount = randInt(1, 9);
  let cursor = startedAt;
  let sessionInput = 0;
  let sessionCache = 0;
  let sessionOutput = 0;

  for (let t = 0; t < turnCount; t++) {
    cursor += randInt(20, 900) * 1000;
    const createdAt = new Date(Math.min(cursor, Date.now()));

    const input = randInt(1_500, 90_000);
    const cache = Math.random() < 0.72 ? Math.round(input * rand(0.1, 0.85)) : 0;
    const output = randInt(180, 9_000);
    sessionInput += input;
    sessionCache += cache;
    sessionOutput += output;

    const skillCount = Math.random() < 0.14 ? 0 : randInt(1, 3);
    const skills = [];
    while (skills.length < skillCount) {
      const skill = pickWeighted(SKILLS);
      if (!skills.includes(skill)) skills.push(skill);
    }

    const roll = Math.random();
    const termination =
      t === turnCount - 1
        ? roll < 0.84
          ? "NO_TOOL_CALL"
          : roll < 0.94
            ? "USER_CANCELED"
            : "ERROR"
        : roll < 0.9
          ? "NO_TOOL_CALL"
          : roll < 0.97
            ? "USER_CANCELED"
            : "ERROR";

    rows.push([
      createdAt,
      user.name,
      user.email,
      user.name,
      harness.name,
      repo,
      `/Users/${user.name}/LG/${repo}`,
      conversationId,
      model,
      [model],
      skills,
      t === 0 ? sessionPrompt : PROMPTS[randInt(0, PROMPTS.length - 1)],
      termination === "USER_CANCELED" ? randInt(800, 20_000) : randInt(2_500, 320_000),
      input,
      cache,
      output,
      sessionInput,
      sessionCache,
      sessionOutput,
      randInt(1, 30),
      randInt(10, 240),
      termination,
      cost(model, input, cache, output),
    ]);
  }
}

const INSERT = `INSERT INTO agent_runs (
  created_at, user_name, user_email, os_user, harness, repo, cwd, conversation_id,
  model_configured, models_used, skills_used, prompt_preview, wall_time_ms,
  turn_input_tokens, turn_cache_tokens, turn_output_tokens,
  session_input_tokens, session_cache_tokens, session_output_tokens,
  turn_tool_calls, session_tool_calls, termination_reason, estimated_cost_usd
) VALUES (
  $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
  $14, $15, $16, $17, $18, $19, $20, $21, $22, $23
)`;

const client = new pg.Client({ connectionString, ssl });
await client.connect();
try {
  await client.query("BEGIN");
  if (reset) {
    await client.query("TRUNCATE agent_runs");
    console.log("· truncated agent_runs");
  }
  for (const row of rows) {
    await client.query(INSERT, row);
  }
  await client.query("COMMIT");
  console.log(`✓ inserted ${rows.length} demo turns`);
} catch (err) {
  await client.query("ROLLBACK");
  throw err;
} finally {
  await client.end();
}
