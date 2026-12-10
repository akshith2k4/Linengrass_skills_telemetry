"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatDateTime, formatDuration, formatTokens } from "@/lib/format";
import type {
  AnalysisReport,
  HumanHandlingLevel,
  RequirementStatus,
  RequirementVerdict,
  SessionAnalysis,
} from "@/lib/types";

type Phase =
  | { status: "idle" }
  | { status: "loading"; refresh: boolean }
  | { status: "ready"; analysis: SessionAnalysis; cached: boolean }
  | { status: "error"; message: string };

type Props = {
  conversationId: string;
  turnCount?: number;
  variant?: "row" | "header";
};

const OUTCOME_LABEL: Record<AnalysisReport["outcome"], string> = {
  shipped: "Shipped",
  partial: "Partial",
  failed: "Failed",
};

const VERDICT_LABEL: Record<RequirementVerdict, string> = {
  "exact-match": "Exact match",
  "mostly-match": "Mostly matched",
  "partial-match": "Partially matched",
  mismatch: "Did not match",
};

const VERDICT_TONE: Record<RequirementVerdict, string> = {
  "exact-match": "ok",
  "mostly-match": "ok",
  "partial-match": "warn",
  mismatch: "bad",
};

const STATUS_LABEL: Record<RequirementStatus, string> = {
  met: "Met",
  partial: "Partial",
  missed: "Missed",
  "not-verifiable": "Couldn't verify",
};

const HANDLING_LABEL: Record<HumanHandlingLevel, string> = {
  none: "No babysitting",
  light: "Light touch",
  moderate: "Moderate babysitting",
  "heavy-babysitting": "Heavy babysitting",
  takeover: "Human takeover",
};

function humanize(value: string): string {
  const words = value.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function turnLabel(turn: number | null): string | null {
  return turn && turn >= 1 ? `Turn ${String(turn).padStart(2, "0")}` : null;
}

function ReportList({
  title,
  items,
  tone,
  empty,
}: {
  title: string;
  items: string[];
  tone: "done" | "missing" | "why";
  empty: string;
}) {
  return (
    <section className="ai-section">
      <h3 className="ai-section-title">{title}</h3>
      {items.length ? (
        <ul className={`ai-list ai-list-${tone}`}>
          {items.map((item, index) => (
            <li key={`${tone}-${index}`}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="ai-empty">{empty}</p>
      )}
    </section>
  );
}

function RequirementsSection({ report }: { report: AnalysisReport }) {
  const { score } = report;
  const requirements = report.requirements ?? {
    verdict: "partial-match" as RequirementVerdict,
    summary: "",
    items: [],
  };
  const tone = VERDICT_TONE[requirements.verdict];
  return (
    <section className="ai-section">
      <h3 className="ai-section-title">
        Did it match the exact requirements?{" "}
        <span className={`ai-badge ai-badge-${tone}`}>{VERDICT_LABEL[requirements.verdict]}</span>
      </h3>
      <p className="ai-section-summary">{requirements.summary}</p>
      {requirements.items.length ? (
        <ul className="ai-req-list">
          {requirements.items.map((item, index) => (
            <li key={`req-${index}`} className="ai-req-item">
              <span className={`ai-req-status ai-req-${item.status}`}>{STATUS_LABEL[item.status]}</span>
              <span className="ai-req-body">
                <span className="ai-req-text">{item.requirement}</span>
                {item.evidence ? <span className="ai-req-evidence">{item.evidence}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ai-empty">
          {score.requirementsTotal > 0
            ? `${score.requirementsMet} of ${score.requirementsTotal} requirements met — press Re-analyze for the item-by-item checklist.`
            : "No explicit requirements could be extracted from this session."}
        </p>
      )}
    </section>
  );
}

function HumanHandlingSection({ report }: { report: AnalysisReport }) {
  const handling = report.humanHandling ?? {
    level: "none" as HumanHandlingLevel,
    steeringTurns: 0,
    correctionTurns: report.cost.corrections,
    clarificationTurns: 0,
    totalUserTurns: 0,
    steeringRatio: 0,
    summary: "",
  };
  const interventions = report.humanInterventions ?? [];
  const followUps = Math.max(0, handling.totalUserTurns - 1);
  const tone =
    handling.level === "none" || handling.level === "light"
      ? "ok"
      : handling.level === "moderate"
        ? "warn"
        : "bad";
  return (
    <section className="ai-section">
      <h3 className="ai-section-title">
        How much human handling?{" "}
        <span className={`ai-badge ai-badge-${tone}`}>{HANDLING_LABEL[handling.level]}</span>
      </h3>
      <p className="ai-section-summary">{handling.summary}</p>
      <div className="ai-handling-stats">
        <span>
          <strong>{handling.steeringTurns}</strong> of {followUps} follow-up turn
          {followUps === 1 ? "" : "s"} needed steering
          {followUps > 0 ? ` (${Math.round(handling.steeringRatio * 100)}%)` : ""}
        </span>
        <span>
          <strong>{handling.correctionTurns}</strong> corrections
        </span>
        <span>
          <strong>{handling.clarificationTurns}</strong> clarifications
        </span>
      </div>

      <h4 className="ai-subheading">What the human had to tell the agent while sitting with it</h4>
      {interventions.length ? (
        <ul className="ai-intervention-list">
          {interventions.map((item, index) => (
            <li key={`intervention-${index}`} className="ai-intervention">
              <div className="ai-intervention-head">
                {turnLabel(item.turn) ? <span className="ai-turn-tag">{turnLabel(item.turn)}</span> : null}
                <span className="ai-badge ai-badge-neutral">{humanize(item.type)}</span>
                <span className="ai-intervention-told">“{item.toldAgent}”</span>
              </div>
              {item.why ? (
                <p className="ai-intervention-line">
                  <span className="ai-line-label">Why they had to say it</span> {item.why}
                </p>
              ) : null}
              {item.effect ? (
                <p className="ai-intervention-line">
                  <span className="ai-line-label">What changed</span> {item.effect}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="ai-empty">
          {handling.steeringTurns > 0
            ? "Steering happened, but this stored analysis predates the per-turn breakdown — press Re-analyze."
            : "Nobody babysat this one — the human gave the brief and left the agent alone."}
        </p>
      )}
    </section>
  );
}

function MissingSection({ report }: { report: AnalysisReport }) {
  // Stored reports are upgraded in analysis-store, but tolerate a flat
  // string list here so an un-migrated cache can never crash the modal.
  const missing = ((report.missing ?? []) as unknown[]).map((raw, index) =>
    typeof raw === "string"
      ? {
          item: raw,
          category: "other",
          rootCause: report.why?.[index] ?? "",
          severity: "major",
          evidenceTurn: null,
        }
      : (raw as AnalysisReport["missing"][number]),
  );
  return (
    <section className="ai-section">
      <h3 className="ai-section-title">Missing — categorized, with root cause</h3>
      {missing.length ? (
        <ul className="ai-missing-list">
          {missing.map((item, index) => (
            <li key={`missing-${index}`} className="ai-missing-item">
              <div className="ai-missing-head">
                <span className="ai-missing-text">{item.item}</span>
                <span className="ai-badge ai-badge-warn">{humanize(item.category)}</span>
                <span
                  className={`ai-badge ${
                    item.severity === "blocker"
                      ? "ai-badge-bad"
                      : item.severity === "major"
                        ? "ai-badge-warn"
                        : "ai-badge-neutral"
                  }`}
                >
                  {item.severity}
                </span>
                {turnLabel(item.evidenceTurn) ? (
                  <span className="ai-turn-tag">{turnLabel(item.evidenceTurn)}</span>
                ) : null}
              </div>
              {item.rootCause ? (
                <p className="ai-intervention-line">
                  <span className="ai-line-label">Root cause</span> {item.rootCause}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="ai-empty">Nothing was missed — no open steps, failures, or gaps found.</p>
      )}
    </section>
  );
}

function PipelineFixesSection({ report }: { report: AnalysisReport }) {
  const fixes = report.pipelineFixes?.length
    ? report.pipelineFixes
    : report.improvement
      ? [{ forCategory: "general" as const, fix: report.improvement, prevents: "" }]
      : [];
  return (
    <section className="ai-section">
      <h3 className="ai-section-title">Pipeline tweaks — to prevent these misses</h3>
      {fixes.length ? (
        <ul className="ai-fix-list">
          {fixes.map((item, index) => (
            <li key={`fix-${index}`} className="ai-fix-item">
              <div className="ai-missing-head">
                <span className="ai-fix-text">{item.fix}</span>
                <span className="ai-badge ai-badge-accent">
                  {item.forCategory === "general" ? "General" : humanize(item.forCategory)}
                </span>
              </div>
              {item.prevents ? (
                <p className="ai-intervention-line">
                  <span className="ai-line-label">Prevents</span> {item.prevents}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="ai-empty">No pipeline fix was returned for this session.</p>
      )}
    </section>
  );
}

function AnalysisReportView({ analysis }: { analysis: SessionAnalysis }) {
  const { report, metrics, usage } = analysis;
  const outcomeTone =
    report.outcome === "shipped" ? "ok" : report.outcome === "partial" ? "warn" : "bad";
  const score = report.score;
  const analystTokens = usage ? usage.inputTokens + usage.outputTokens : 0;
  const cost = usage?.costUsd ?? 0;

  return (
    <div className="ai-report">
      <div className={`ai-outcome ai-outcome-${outcomeTone}`}>
        <div className={`ai-outcome-label ai-outcome-label-${outcomeTone}`}>
          {OUTCOME_LABEL[report.outcome]}
        </div>
        <p className="ai-outcome-line">{report.outcomeLine}</p>
      </div>

      <div className="ai-scoreboard">
        <div className="ai-score-card">
          <div className="ai-score-label">Score</div>
          <div className="ai-score-value">
            {score.value}
            <span className="ai-score-max">/100</span>
          </div>
          <div className="ai-score-bar" aria-hidden="true">
            <span style={{ width: `${score.value}%` }} />
          </div>
          <div className="ai-score-formula">{score.formula}</div>
        </div>

        <div className="ai-cost">
          <div className="ai-cost-card">
            <div className="ai-cost-label">Tokens</div>
            <div className="ai-cost-value">{formatTokens(metrics.totalTokens)}</div>
            <div className="ai-cost-sub">
              {formatTokens(metrics.inputTokens)} in · {formatTokens(metrics.cacheTokens)} cache ·{" "}
              {formatTokens(metrics.outputTokens)} out
            </div>
          </div>
          <div className="ai-cost-card">
            <div className="ai-cost-label">Sum of turn wall times</div>
            <div className="ai-cost-value">
              {metrics.wallTimeMs == null ? "–" : formatDuration(metrics.wallTimeMs)}
            </div>
            <div className="ai-cost-sub">
              {metrics.turns} turns · {metrics.toolCalls} tools
              {(metrics.unknownWallTurns ?? 0) > 0
                ? ` · ${metrics.unknownWallTurns} unknown`
                : ""}
            </div>
          </div>
          <div className="ai-cost-card">
            <div className="ai-cost-label">Corrections</div>
            <div className="ai-cost-value">{report.cost.corrections}</div>
            <div className="ai-cost-sub">user redo / reject turns</div>
          </div>
          <div className="ai-cost-card">
            <div className="ai-cost-label">Retries</div>
            <div className="ai-cost-value">{report.cost.retries}</div>
            <div className="ai-cost-sub">
              {metrics.errorTurns} errors · {metrics.canceledTurns} canceled
            </div>
          </div>
        </div>
      </div>

      <p className="ai-cost-note">{report.cost.notes}</p>

      <RequirementsSection report={report} />
      <HumanHandlingSection report={report} />

      <ReportList
        title="Done — plan items + files touched"
        items={report.done}
        tone="done"
        empty="No completed items with evidence in the transcript."
      />
      <MissingSection report={report} />
      <PipelineFixesSection report={report} />

      <div className="ai-report-foot">
        <span>
          {analysis.usage
            ? `${analystTokens ? formatTokens(analystTokens) : "?"} analyst tokens${
                cost > 0 ? ` · $${cost.toFixed(4)}` : " · free"
              }`
            : "analyst usage not reported"}
        </span>
        <span>Generated {formatDateTime(analysis.createdAt)}</span>
      </div>
    </div>
  );
}

export function AnalyzeSessionButton({ conversationId, turnCount, variant = "row" }: Props) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>({ status: "idle" });
  const closeRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) bodyRef.current?.scrollTo({ top: 0 });
  }, [open]);

  useEffect(() => {
    if (phase.status === "ready") bodyRef.current?.scrollTo({ top: 0 });
  }, [phase.status]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function load(refresh: boolean) {
    setPhase({ status: "loading", refresh });
    try {
      const url = `/api/sessions/${encodeURIComponent(conversationId)}/analyze${
        refresh ? "?refresh=1" : ""
      }`;
      const response = await fetch(url, { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as {
        analysis?: SessionAnalysis;
        cached?: boolean;
        error?: string;
      };
      if (!response.ok || !data.analysis) {
        throw new Error(data.error || `Analysis failed (HTTP ${response.status}).`);
      }
      setPhase({ status: "ready", analysis: data.analysis, cached: Boolean(data.cached) });
    } catch (err) {
      setPhase({
        status: "error",
        message: err instanceof Error ? err.message : "Analysis failed. Retry once.",
      });
    }
  }

  function trigger() {
    setOpen(true);
    if (phase.status === "idle" || phase.status === "error") {
      void load(false);
    }
  }

  const busy = phase.status === "loading";

  return (
    <>
      <button
        type="button"
        className={`ai-trigger ai-trigger-${variant}${busy ? " is-busy" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          trigger();
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Analyze this session with SubQ Savant 1.4"
      >
        <span className="ai-spark" aria-hidden="true">
          ✦
        </span>
        {variant === "row" ? "Analyze" : "Analyze with AI"}
      </button>

      {mounted && open
        ? createPortal(
            <div
              className="ai-overlay"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setOpen(false);
              }}
            >
              <div
                className="ai-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                data-ai-dialog=""
              >
                <header className="ai-modal-head">
                  <div>
                    <div className="eyebrow">AI review · Post-mortem</div>
                    <h2 id={titleId}>What actually happened</h2>
                  </div>
                  <button
                    ref={closeRef}
                    type="button"
                    className="ai-close"
                    onClick={() => setOpen(false)}
                    aria-label="Close analysis"
                  >
                    ×
                  </button>
                </header>

                <div className="ai-modal-body" ref={bodyRef}>
                  {phase.status === "loading" ? (
                    <div className="ai-loading" role="status">
                      <span className="ai-spinner" aria-hidden="true" />
                      <div className="ai-loading-title">
                        {phase.refresh ? "Re-analyzing the session…" : "Analyzing the session…"}
                      </div>
                      <p className="ai-loading-sub">
                        SubQ Savant 1.4 is reading {turnCount ? `${turnCount} ` : ""}turns, tools,
                        token usage and failure signals. This usually takes 10–30 seconds.
                      </p>
                    </div>
                  ) : null}

                  {phase.status === "error" ? (
                    <div className="ai-error" role="alert">
                      <div className="ai-error-title">Analysis failed</div>
                      <p>{phase.message}</p>
                      <div className="ai-error-actions">
                        <button type="button" className="ai-btn" onClick={() => void load(false)}>
                          Try again
                        </button>
                        <button
                          type="button"
                          className="ai-btn ai-btn-ghost"
                          onClick={() => setOpen(false)}
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {phase.status === "ready" ? (
                    <>
                      {phase.cached ? (
                        <div className="ai-cached">
                          Showing the latest stored analysis. Re-run it to pick up new turns.
                        </div>
                      ) : null}
                      <AnalysisReportView analysis={phase.analysis} />
                    </>
                  ) : null}
                </div>

                <footer className="ai-modal-foot">
                  <span className="ai-foot-meta">
                    {phase.status === "ready" ? phase.analysis.model : "subq-savant-1.4-free"}
                  </span>
                  <div className="ai-foot-actions">
                    {variant === "row" ? (
                      <Link
                        className="ai-btn ai-btn-ghost"
                        href={`/sessions/${encodeURIComponent(conversationId)}`}
                      >
                        Open session
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      className="ai-btn"
                      onClick={() => void load(true)}
                      disabled={busy}
                    >
                      {busy ? "Analyzing…" : "Re-analyze"}
                    </button>
                  </div>
                </footer>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
