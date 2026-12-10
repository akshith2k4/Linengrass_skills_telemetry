import { getPool, hasDatabase } from "@/lib/db";
import type {
  AnalysisMetrics,
  AnalysisReport,
  HumanHandlingLevel,
  MissingItem,
  RequirementItem,
  SessionAnalysis,
} from "@/lib/types";

type AnalysisPayload = {
  report: AnalysisReport;
  metrics: AnalysisMetrics;
};

/** Shape stored before the requirements/babysitting/pipeline-fix report. */
type LegacyReport = Partial<AnalysisReport> & {
  missing?: unknown;
  why?: string[];
};

function levelFromCorrections(corrections: number, turns: number): HumanHandlingLevel {
  if (corrections <= 0) return "none";
  if (corrections <= 1) return "light";
  const followUps = Math.max(0, turns - 1);
  if (followUps <= 0 || corrections / followUps <= 0.2) return "light";
  if (corrections / followUps <= 0.5) return "moderate";
  return "heavy-babysitting";
}

/**
 * Upgrade a stored report to the current shape without re-running the model:
 * flat missing/why pairs become categorized items, done/missing become the
 * requirement checklist, and the single improvement becomes a pipeline fix.
 * Per-turn babysitting detail cannot be reconstructed — it stays empty and
 * the UI prompts a Re-analyze for those sessions.
 */
/** Exported for tests. */
export function upgradeReport(raw: unknown, metrics: AnalysisMetrics): AnalysisReport | null {
  if (!raw || typeof raw !== "object") return null;
  const report = raw as LegacyReport;
  const missingRaw = Array.isArray(report.missing) ? report.missing : [];
  const alreadyCurrent =
    Boolean(report.requirements) &&
    Boolean(report.humanHandling) &&
    Array.isArray(report.humanInterventions) &&
    Array.isArray(report.pipelineFixes) &&
    missingRaw.every((item) => item && typeof item === "object");
  if (alreadyCurrent) return raw as AnalysisReport;
  if (!report.outcome || !report.score || !report.cost) return null;

  const whyList = Array.isArray(report.why) ? report.why : [];
  const missing: MissingItem[] = missingRaw.map((item, index) => {
    if (item && typeof item === "object") return item as MissingItem;
    return {
      item: String(item),
      category: "other",
      rootCause: whyList[index] ?? "",
      severity: "major",
      evidenceTurn: null,
    };
  });
  const doneItems: RequirementItem[] = (report.done ?? []).map((item) => ({
    requirement: item,
    status: "met",
    evidence: "",
  }));
  const missedItems: RequirementItem[] = missing.map((item) => ({
    requirement: item.item,
    status: "missed",
    evidence: "",
  }));
  const items = [...doneItems, ...missedItems];
  const met = report.score.requirementsMet ?? doneItems.length;
  const total = report.score.requirementsTotal ?? items.length;
  const corrections = report.cost.corrections ?? 0;
  const followUps = Math.max(0, metrics.turns - 1);

  return {
    ...(report as AnalysisReport),
    requirements: {
      verdict:
        total > 0 && met >= total && missing.length === 0
          ? "exact-match"
          : met === 0
            ? "mismatch"
            : "partial-match",
      summary: report.outcomeLine ?? "Stored analysis predates the requirement checklist — press Re-analyze for the full breakdown.",
      items,
    },
    humanHandling: {
      level: levelFromCorrections(corrections, metrics.turns),
      steeringTurns: corrections,
      correctionTurns: corrections,
      clarificationTurns: 0,
      totalUserTurns: metrics.turns,
      steeringRatio: followUps > 0 ? corrections / followUps : 0,
      summary:
        corrections > 0
          ? `Human corrected the agent ${corrections} time${corrections === 1 ? "" : "s"}. Stored analysis predates per-turn babysitting detail — press Re-analyze.`
          : "Human gave the brief and left the agent alone — no babysitting turns.",
    },
    humanInterventions: [],
    missing,
    why: missing.map((item) => item.rootCause).filter(Boolean),
    pipelineFixes: report.improvement
      ? [{ forCategory: "general", fix: report.improvement, prevents: "" }]
      : [],
  };
}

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
    const report = upgradeReport(payload.report, payload.metrics);
    if (!report) return null;

    const inputTokens = num(row.input_tokens);
    const outputTokens = num(row.output_tokens);
    const costUsd = numOrNull(row.cost_usd);

    return {
      conversationId,
      model: row.model,
      createdAt: toIso(row.created_at),
      report,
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
