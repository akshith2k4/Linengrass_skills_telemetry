#!/usr/bin/env node
// Finds already-duplicated turns (same conversation + timestamp + wall time +
// turn tokens + tool calls + prompt + assistant response) inserted before the
// hook sent event_id, and optionally deletes all but the earliest row.
//
// Usage:
//   npm run dedupe                # dry run: list duplicate groups, delete nothing
//   npm run dedupe -- --delete    # back up the later rows to backups/*.json, then delete them
//   npm run dedupe -- --delete --backup=/path/to/backup.json
//
// The backup is written BEFORE any delete, and the script aborts if it cannot
// be written. Review the dry-run output by hand before passing --delete.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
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

const args = process.argv.slice(2);
const doDelete = args.includes("--delete");
const backupArg = args.find((a) => a.startsWith("--backup="));
const backupPath = backupArg
  ? backupArg.slice("--backup=".length)
  : path.join(
      "backups",
      `agent_runs-duplicates-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
    );

const sslMode = (process.env.DATABASE_SSL || "").toLowerCase();
const ssl =
  sslMode === "disable" ? false : sslMode === "no-verify" ? { rejectUnauthorized: false } : undefined;

// A group is only a duplicate when every identifying field matches. Rows are
// ordered earliest-first; the first row in each group is the keeper.
const GROUP_SQL = `
  WITH ranked AS (
    SELECT *,
      row_number() OVER w AS dup_rn,
      count(*) OVER p AS group_n
    FROM agent_runs
    WINDOW
      p AS (PARTITION BY conversation_id, created_at, wall_time_ms,
              turn_input_tokens, turn_cache_tokens, turn_output_tokens,
              turn_tool_calls, prompt_preview, assistant_response),
      w AS (PARTITION BY conversation_id, created_at, wall_time_ms,
              turn_input_tokens, turn_cache_tokens, turn_output_tokens,
              turn_tool_calls, prompt_preview, assistant_response
            ORDER BY created_at ASC, id ASC)
  )
  SELECT * FROM ranked
  WHERE group_n > 1
  ORDER BY conversation_id, created_at ASC, dup_rn ASC`;

function groupKey(r) {
  return JSON.stringify([
    r.conversation_id,
    new Date(r.created_at).toISOString(),
    r.wall_time_ms,
    String(r.turn_input_tokens),
    String(r.turn_cache_tokens),
    String(r.turn_output_tokens),
    r.turn_tool_calls,
    r.prompt_preview,
    r.assistant_response,
  ]);
}

const client = new pg.Client({ connectionString, ssl });
await client.connect();
try {
  const { rows } = await client.query(GROUP_SQL);
  const groups = new Map();
  for (const row of rows) {
    const key = groupKey(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  const redundant = [];
  for (const group of groups.values()) {
    const [keep, ...drop] = group;
    console.log(
      `duplicate ×${group.length}  conversation=${keep.conversation_id}  ` +
        `timestamp=${new Date(keep.created_at).toISOString()}  wall=${keep.wall_time_ms}ms  ` +
        `turn_tokens=${Number(keep.turn_input_tokens) + Number(keep.turn_cache_tokens) + Number(keep.turn_output_tokens)}  ` +
        `tools=${keep.turn_tool_calls}`,
    );
    console.log(
      `  response: ${JSON.stringify(String(keep.assistant_response ?? "").slice(0, 120))}`,
    );
    console.log(`  keep    ${keep.id}${keep.event_id ? `  event_id=${keep.event_id}` : ""}`);
    for (const row of drop) {
      console.log(`  delete  ${row.id}${row.event_id ? `  event_id=${row.event_id}` : ""}`);
      redundant.push(row);
    }
  }

  if (!redundant.length) {
    console.log("✓ no duplicate turns found");
  } else if (!doDelete) {
    console.log(
      `\nDry run: ${redundant.length} redundant row(s) in ${groups.size} group(s). ` +
        "Review them, then re-run with --delete to back up and remove the later rows.",
    );
  } else {
    await mkdir(path.dirname(backupPath), { recursive: true });
    await writeFile(
      backupPath,
      JSON.stringify({ exportedAt: new Date().toISOString(), rows: redundant }, null, 2),
      "utf8",
    );
    console.log(`\n✓ backed up ${redundant.length} row(s) to ${backupPath}`);

    const ids = redundant.map((r) => r.id);
    const deleted = await client.query("DELETE FROM agent_runs WHERE id = ANY($1::uuid[])", [
      ids,
    ]);
    console.log(`✓ deleted ${deleted.rowCount} duplicate row(s) (kept the earliest in each group)`);
  }
} finally {
  await client.end();
}
