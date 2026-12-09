import { getPool, hasDatabase } from "@/lib/db";
import type { AnalysisMetrics, AnalysisReport, SessionAnalysis } from "@/lib/types";

type AnalysisPayload = {
  report: AnalysisReport;
  metrics: AnalysisMetrics;
};

type AnalysisRow = {
  model: string;
  payload: unknown;
  input_tokens: unknown;
  output_tokens: unknown;
  cost_usd: unknown;
  created_at: Date | string;
};

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function numOrNull(value: unknown): number | null {
  if (value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function isMissingTable(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "42P01",
  );
}

export async function getStoredAnalysis(
  conversationId: string,
): Promise<SessionAnalysis | null> {
  if (!hasDatabase()) return null;
  try {
    const { rows } = await getPool().query<AnalysisRow>(
      `SELECT model, payload, input_tokens, output_tokens, cost_usd, created_at
       FROM session_analyses
       WHERE conversation_id = $1`,
      [conversationId],
    );
    const row = rows[0];
    if (!row) return null;

    let rawPayload = row.payload as unknown;
    if (typeof rawPayload === "string") {
      try {
        rawPayload = JSON.parse(rawPayload) as unknown;
      } catch {
        return null;
      }
    }
    const payload = rawPayload as AnalysisPayload | null;
    if (!payload?.report || !payload.metrics) return null;

    const inputTokens = num(row.input_tokens);
    const outputTokens = num(row.output_tokens);
    const costUsd = numOrNull(row.cost_usd);

    return {
      conversationId,
      model: row.model,
      createdAt: toIso(row.created_at),
      report: payload.report,
      metrics: payload.metrics,
      usage:
        inputTokens || outputTokens || costUsd
          ? { inputTokens, outputTokens, costUsd }
          : null,
    };
  } catch (err) {
    if (!isMissingTable(err)) {
      console.error("[analysis] failed to read stored analysis", err);
    }
    return null;
  }
}

export async function saveAnalysis(analysis: SessionAnalysis): Promise<boolean> {
  if (!hasDatabase()) return false;
  try {
    await getPool().query(
      `INSERT INTO session_analyses (
         conversation_id, model, payload, input_tokens, output_tokens, cost_usd, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (conversation_id) DO UPDATE SET
         model = EXCLUDED.model,
         payload = EXCLUDED.payload,
         input_tokens = EXCLUDED.input_tokens,
         output_tokens = EXCLUDED.output_tokens,
         cost_usd = EXCLUDED.cost_usd,
         created_at = now()`,
      [
        analysis.conversationId,
        analysis.model,
        JSON.stringify({ report: analysis.report, metrics: analysis.metrics }),
        analysis.usage?.inputTokens ?? 0,
        analysis.usage?.outputTokens ?? 0,
        analysis.usage?.costUsd ?? 0,
      ],
    );
    return true;
  } catch (err) {
    if (!isMissingTable(err)) {
      console.error("[analysis] failed to store analysis", err);
    }
    return false;
  }
}
