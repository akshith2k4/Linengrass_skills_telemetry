"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatDateTime, formatDuration, formatTokens } from "@/lib/format";
import type { AnalysisReport, SessionAnalysis } from "@/lib/types";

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
            <div className="ai-cost-label">Wall time</div>
            <div className="ai-cost-value">
              {metrics.wallTimeMs == null ? "–" : formatDuration(metrics.wallTimeMs)}
            </div>
            <div className="ai-cost-sub">
              {metrics.turns} turns · {metrics.toolCalls} tools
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

      <div className="ai-detail-grid">
        <ReportList
          title="Done — plan items + files touched"
          items={report.done}
          tone="done"
          empty="No completed items with evidence in the transcript."
        />
        <ReportList
          title="Missing — open steps + edge cases"
          items={report.missing}
          tone="missing"
          empty="No open steps or missed edge cases found."
        />
      </div>

      <ReportList
        title="Why — root cause per miss"
        items={report.why}
        tone="why"
        empty="No misses, so no root causes to explain."
      />

      <section className="ai-improvement">
        <div className="ai-improvement-label">Improvement for next run</div>
        <p>{report.improvement}</p>
      </section>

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
