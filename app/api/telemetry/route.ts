import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPool, hasDatabase } from "@/lib/db";
import { newAnswerKey, newPromptKey, uploadAnswer, uploadPrompt } from "@/lib/storage";
import { normalizeTelemetry, PayloadError, type NormalizedRun } from "@/lib/telemetry";

export const runtime = "nodejs";

// A telemetry turn normally fits in a few KB, but a full assistant answer can
// run to hundreds of KB; anything past this is a mistake or abuse.
const MAX_BODY_BYTES = 2 * 1024 * 1024;

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.TELEMETRY_API_KEY?.trim();
  if (!expected) return true;
  const candidates = [
    req.headers.get("x-api-key"),
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, ""),
    // The local hook only POSTs a URL, so allow ?key=... for it.
    new URL(req.url).searchParams.get("key"),
  ];
  return candidates.some((value) => {
    const candidate = value?.trim();
    return Boolean(candidate) && safeEqual(candidate as string, expected);
  });
}

/**
 * Inserts one turn. Returns true when a row was inserted, false when the
 * event_id was already stored (a retried POST) — the unique partial index on
 * event_id is the guard, so concurrent duplicates cannot slip through either.
 * Runs without an event_id (old clients) always insert.
 */
async function insertRun(run: NormalizedRun): Promise<boolean> {
  const pool = getPool();
  if (run.eventId) {
    // Fast path for the common retry case: skip the storage upload entirely.
    const existing = await pool.query("SELECT 1 FROM agent_runs WHERE event_id = $1 LIMIT 1", [
      run.eventId,
    ]);
    if (existing.rowCount) return false;
  }

  // Upload the full answer and the full user prompt to object storage; the row
  // keeps short previews plus the object keys. If storage is unavailable, keep
  // more of the text in the row instead of losing it.
  const answer = run.assistantResponse;
  const prompt = run.prompt;
  const answerKey = answer ? newAnswerKey(run.conversationId) : null;
  const promptKey = prompt ? newPromptKey(run.conversationId) : null;
  const [answerStored, promptStored] = await Promise.all([
    answerKey && answer ? uploadAnswer(answerKey, answer) : false,
    promptKey && prompt ? uploadPrompt(promptKey, prompt) : false,
  ]);
  const storedAnswerKey = answerStored ? answerKey : null;
  const storedPromptKey = promptStored ? promptKey : null;
  const answerPreview = answer ? answer.slice(0, storedAnswerKey ? 2_000 : 20_000) : null;
  const promptPreview = prompt ? prompt.slice(0, storedPromptKey ? 2_000 : 20_000) : null;

  const inserted = await pool.query(
    `INSERT INTO agent_runs (
       event_id, turn_start_timestamp, timezone_offset_minutes,
       created_at, user_name, user_email, os_user, harness, repo, cwd, conversation_id,
       model_configured, models_used, skills_used, prompt_preview, wall_time_ms,
       turn_input_tokens, turn_cache_tokens, turn_output_tokens,
       session_input_tokens, session_cache_tokens, session_output_tokens,
       turn_tool_calls, session_tool_calls, termination_reason,
       assistant_response, assistant_response_key, prompt_key
     ) VALUES (
       $1, $2, $3,
       coalesce($4, now()), $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
       $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28
     )
     ON CONFLICT (event_id) WHERE event_id IS NOT NULL DO NOTHING
     RETURNING id`,
    [
      run.eventId,
      run.turnStartTimestamp,
      run.timezoneOffsetMinutes,
      run.createdAt,
      run.userName,
      run.userEmail,
      run.osUser,
      run.harness,
      run.repo,
      run.cwd,
      run.conversationId,
      run.modelConfigured,
      run.modelsUsed,
      run.skillsUsed,
      promptPreview,
      run.wallTimeMs,
      run.turnInputTokens,
      run.turnCacheTokens,
      run.turnOutputTokens,
      run.sessionInputTokens,
      run.sessionCacheTokens,
      run.sessionOutputTokens,
      run.turnToolCalls,
      run.sessionToolCalls,
      run.terminationReason,
      answerPreview,
      storedAnswerKey,
      storedPromptKey,
    ],
  );
  return inserted.rowCount != null ? inserted.rowCount > 0 : inserted.rows.length > 0;
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!hasDatabase()) {
    return NextResponse.json(
      { ok: false, error: "Ingest is not configured: DATABASE_URL is missing" },
      { status: 503 },
    );
  }

  const raw = await req.text();
  // Byte length, not `raw.length`: the limit is about request size, and a
  // multibyte prompt/answer would otherwise pass the check as fewer "chars".
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: "Payload too large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  let run: NormalizedRun;
  try {
    run = normalizeTelemetry(body, req.headers.get("x-event-id"));
  } catch (err) {
    if (err instanceof PayloadError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
    }
    throw err;
  }

  // Insert before responding so a retried POST can be answered truthfully
  // (`duplicate: true`, no second row). A failed insert returns 5xx so the
  // hook's retry/spool logic can try again instead of losing the turn.
  try {
    const inserted = await insertRun(run);
    return NextResponse.json({ ok: true, accepted: true, duplicate: !inserted }, { status: 202 });
  } catch (err) {
    console.error("[telemetry] failed to store run", err);
    return NextResponse.json(
      { ok: false, error: "Failed to store telemetry; retry later" },
      { status: 503 },
    );
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "linengrass-telemetry-ingest",
    accepts: "POST /api/telemetry",
  });
}
