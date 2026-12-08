import { timingSafeEqual } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { getPool, hasDatabase } from "@/lib/db";
import { estimateCostUsd } from "@/lib/pricing";
import { newAnswerKey, uploadAnswer } from "@/lib/storage";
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

async function insertRun(run: NormalizedRun): Promise<void> {
  const model = run.modelConfigured ?? run.modelsUsed[0] ?? null;
  const cost = estimateCostUsd(model, {
    input: run.turnInputTokens,
    cacheRead: run.turnCacheTokens,
    output: run.turnOutputTokens,
  });

  // Upload the full answer to object storage; the row keeps a short preview
  // plus the object key. If storage is unavailable, keep more of the text.
  const answer = run.assistantResponse;
  let answerKey: string | null = null;
  if (answer) {
    answerKey = newAnswerKey(run.conversationId);
    if (!(await uploadAnswer(answerKey, answer))) answerKey = null;
  }
  const answerPreview = answer
    ? answer.slice(0, answerKey ? 2_000 : 20_000)
    : null;

  await getPool().query(
    `INSERT INTO agent_runs (
       created_at, user_name, user_email, os_user, harness, repo, cwd, conversation_id,
       model_configured, models_used, skills_used, prompt_preview, wall_time_ms,
       turn_input_tokens, turn_cache_tokens, turn_output_tokens,
       session_input_tokens, session_cache_tokens, session_output_tokens,
       turn_tool_calls, session_tool_calls, termination_reason, estimated_cost_usd,
       assistant_response, assistant_response_key
     ) VALUES (
       coalesce($1, now()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
       $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25
     )`,
    [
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
      run.promptPreview,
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
      cost,
      answerPreview,
      answerKey,
    ],
  );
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
  if (raw.length > MAX_BODY_BYTES) {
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
    run = normalizeTelemetry(body);
  } catch (err) {
    if (err instanceof PayloadError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
    }
    throw err;
  }

  // Respond 202 immediately; the insert finishes after the response is sent,
  // so a cold database can never make the local hook time out.
  after(async () => {
    try {
      await insertRun(run);
    } catch (err) {
      console.error("[telemetry] failed to store run", err);
    }
  });

  return NextResponse.json({ ok: true, accepted: true }, { status: 202 });
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "linengrass-telemetry-ingest",
    accepts: "POST /api/telemetry",
  });
}
