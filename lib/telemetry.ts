// Normalizes the payloads shipped by scripts/telemetry_hook.py (Antigravity)
// and compatible harnesses (Claude Code, Codex) into one insertable shape.
// Unknown / missing fields degrade to safe defaults instead of rejecting the turn:
// telemetry should never break an agent session.

export type NormalizedRun = {
  /** Stable per-turn id from the hook (body `event_id` or `x-event-id` header); null for old clients. */
  eventId: string | null;
  /** Real turn start (`turn_start_timestamp`), distinct from the end-of-turn `timestamp` in createdAt. */
  turnStartTimestamp: Date | null;
  /** Minutes ahead of UTC at capture time (e.g. 330 for IST); display still uses the viewer's zone. */
  timezoneOffsetMinutes: number | null;
  createdAt: Date | null;
  userName: string;
  userEmail: string | null;
  osUser: string | null;
  harness: string;
  repo: string | null;
  cwd: string | null;
  conversationId: string;
  modelConfigured: string | null;
  modelsUsed: string[];
  skillsUsed: string[];
  /** Full user prompt as sent by the hook — the route decides how much of it the row keeps. */
  prompt: string | null;
  assistantResponse: string | null;
  wallTimeMs: number | null;
  turnInputTokens: number;
  turnCacheTokens: number;
  turnOutputTokens: number;
  sessionInputTokens: number;
  sessionCacheTokens: number;
  sessionOutputTokens: number;
  turnToolCalls: number;
  sessionToolCalls: number;
  terminationReason: string | null;
};

/**
 * Longest prompt / answer the ingest accepts. This is an abuse guard, not a
 * preview length: the full text is kept and shipped to object storage, and the
 * row only stores a short preview of it.
 */
const MAX_TEXT_CHARS = 200_000;

type Dict = Record<string, unknown>;

function asDict(value: unknown): Dict {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Dict) : {};
}

function str(value: unknown, max = 2000): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function firstStr(...values: unknown[]): string | null {
  for (const value of values) {
    const s = str(value);
    if (s) return s;
  }
  return null;
}

function num(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.round(value));
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, Math.round(parsed));
  }
  return 0;
}

function firstNum(...values: unknown[]): number {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== "") {
      const n = num(value);
      if (n > 0) return n;
    }
  }
  return 0;
}

function strArray(value: unknown, max = 50): string[] {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  const out: string[] = [];
  for (const item of raw) {
    const s = str(item, 120);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Signed zone offset in minutes (IST = 330, PST = -480). Values outside ±14h are rejected. */
function parseOffsetMinutes(value: unknown): number | null {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : NaN;
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  return rounded >= -840 && rounded <= 840 ? rounded : null;
}

function tokens(...sources: unknown[]): { input: number; cacheRead: number; output: number } {
  let input = 0;
  let cacheRead = 0;
  let output = 0;
  for (const source of sources) {
    const t = asDict(source);
    input += firstNum(t.input, t.input_tokens, t.inputTokens, t.prompt_tokens);
    cacheRead += firstNum(
      t.cache_read,
      t.cache_read_input_tokens,
      t.cacheRead,
      t.cache_read_tokens,
      t.cached_input_tokens,
    );
    output += firstNum(t.output, t.output_tokens, t.outputTokens, t.completion_tokens);
  }
  return { input, cacheRead, output };
}

export class PayloadError extends Error {}

export function normalizeTelemetry(body: unknown, headerEventId?: string | null): NormalizedRun {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new PayloadError("Body must be a JSON object");
  }
  const p = body as Dict;
  const turn = tokens(p.turn_tokens, p.turn);
  const session = tokens(p.session_tokens, p.session);

  const models = strArray(p.models_used ?? p.modelsUsed ?? p.models);
  const modelConfigured = firstStr(p.model_configured, p.modelConfigured, p.model, models[0]);

  return {
    // Body wins over the header (spec: `event_id || x-event-id`); no event_id
    // at all is fine — old clients keep inserting with a NULL event_id.
    eventId: firstStr(p.event_id, p.eventId) ?? str(headerEventId, 500),
    turnStartTimestamp: parseDate(
      p.turn_start_timestamp ?? p.turnStartTimestamp ?? p.turn_start_at ?? p.turnStartAt,
    ),
    timezoneOffsetMinutes: parseOffsetMinutes(
      p.timezone_offset_minutes ?? p.timezoneOffsetMinutes ?? p.tz_offset_minutes,
    ),
    createdAt: parseDate(p.timestamp ?? p.created_at ?? p.createdAt),
    userName: firstStr(p.user, p.user_name, p.userName, p.os_user, p.osUser) ?? "unknown",
    userEmail: firstStr(p.user_email, p.userEmail),
    osUser: firstStr(p.os_user, p.osUser),
    harness: firstStr(p.harness, p.agent, p.client) ?? "unknown",
    repo: firstStr(p.repo, p.repository, p.project),
    cwd: firstStr(p.cwd, p.working_directory, p.workspace),
    conversationId:
      firstStr(p.conversation_id, p.conversationId, p.session_id, p.sessionId, p.thread_id) ??
      "unknown",
    modelConfigured,
    modelsUsed: models,
    skillsUsed: strArray(p.skills_used ?? p.skillsUsed ?? p.skills),
    // No preview cut here: the hook ships the whole prompt, and truncating it
    // to a "preview" at ingest threw the rest away before it could be stored
    // in object storage. Only the abuse guard above applies.
    prompt: str(
      p.prompt_preview ?? p.promptPreview ?? p.prompt ?? p.lastUserInput,
      MAX_TEXT_CHARS,
    ),
    assistantResponse: str(
      p.assistant_response ?? p.assistantResponse ?? p.answer ?? p.response,
      MAX_TEXT_CHARS,
    ),
    wallTimeMs: (() => {
      const ms = firstNum(p.wall_time_ms, p.wallTimeMs, p.duration_ms);
      if (ms > 0) return ms;
      const seconds = firstNum(p.wall_time_s, p.duration_s);
      return seconds > 0 ? Math.round(seconds * 1000) : null;
    })(),
    turnInputTokens: turn.input || firstNum(p.turn_input_tokens, p.input_tokens),
    turnCacheTokens: turn.cacheRead || firstNum(p.turn_cache_tokens, p.cache_read_tokens),
    turnOutputTokens: turn.output || firstNum(p.turn_output_tokens, p.output_tokens),
    sessionInputTokens: session.input || firstNum(p.session_input_tokens),
    sessionCacheTokens: session.cacheRead || firstNum(p.session_cache_tokens),
    sessionOutputTokens: session.output || firstNum(p.session_output_tokens),
    turnToolCalls: firstNum(p.turn_tool_calls, p.turnToolCalls),
    sessionToolCalls: firstNum(p.session_tool_calls, p.sessionToolCalls),
    terminationReason: firstStr(p.termination_reason, p.terminationReason),
  };
}
