export type Filters = {
  days: number;
  user: string;
  repo: string;
  harness: string;
};

export type Summary = {
  runs: number;
  sessions: number;
  users: number;
  repos: number;
  avgWallMs: number | null;
  turnTokens: number;
  avgTurnTokens: number | null;
  inputTokens: number;
  cacheTokens: number;
  outputTokens: number;
  clean: number;
  canceled: number;
  errors: number;
  untagged: number;
  lastSeen: string | null;
};

export type SessionRow = {
  conversationId: string;
  userName: string;
  repo: string | null;
  harness: string;
  modelsUsed: string[];
  skillsUsed: string[];
  turnCount: number;
  /** Sum of known turn wall times only (null wall times excluded). */
  totalWallMs: number | null;
  /** Turns whose wall_time_ms was never reported. */
  unknownWallTurns?: number;
  /** Earliest resolved turn start → latest timestamp. */
  sessionSpanMs?: number | null;
  /** sessionSpanMs − totalWallMs; includes unknown turn time when unknownWallTurns > 0. */
  betweenTurnsMs?: number | null;
  /** Sum of per-turn tokens (correct total). */
  totalTokens: number;
  /** Latest record's cumulative session tokens — never summed across records. */
  sessionTokens?: number;
  /** Sum of per-turn tool calls (correct total). */
  totalToolCalls?: number;
  /** Latest record's cumulative session tool calls. */
  sessionToolCalls?: number;
  firstPrompt: string | null;
  lastStatus: string | null;
  /** Earliest turn start (turn_start_timestamp, else timestamp − wall_time_ms). */
  startedAt: string;
  /** Latest timestamp (end of the last turn to finish). */
  lastActiveAt: string;
};

export type SessionTurn = {
  id: string;
  /** Dedup key from the hook, when sent; use as React key ahead of `id`. */
  eventId?: string | null;
  /** End-of-turn timestamp (the hook's `timestamp`, stored in created_at). */
  createdAt: string;
  /** Resolved turn start: turn_start_timestamp, else createdAt − wallTimeMs, else null. */
  turnStartAt?: string | null;
  /** Capture-zone offset in minutes (IST = 330); display converts to the viewer's zone. */
  timezoneOffsetMinutes?: number | null;
  user: string;
  harness: string;
  repo: string | null;
  prompt: string | null;
  assistantResponse: string | null;
  skills: string[];
  models: string[];
  wallTimeMs: number | null;
  inputTokens: number;
  cacheTokens: number;
  outputTokens: number;
  totalTokens: number;
  toolCalls: number;
  /** Cumulative session totals as reported on THIS record — use the latest turn's, never sum these. */
  sessionInputTokens?: number;
  sessionCacheTokens?: number;
  sessionOutputTokens?: number;
  sessionToolCalls?: number;
  terminationReason: string | null;
};

export type FilterOptions = {
  users: string[];
  repos: string[];
  harnesses: string[];
};

export type AnalysisOutcome = "shipped" | "partial" | "failed";

/** Did the session match the exact requirements the user asked for? */
export type RequirementVerdict =
  | "exact-match"
  | "mostly-match"
  | "partial-match"
  | "mismatch";

export type RequirementStatus = "met" | "partial" | "missed" | "not-verifiable";

export type RequirementItem = {
  /** One distinct deliverable the user explicitly asked for. */
  requirement: string;
  status: RequirementStatus;
  /** Transcript evidence for the status, e.g. "Turn 04 · edited lib/foo.ts; tests reported 12/12". */
  evidence: string;
};

export type RequirementsReport = {
  verdict: RequirementVerdict;
  summary: string;
  items: RequirementItem[];
};

/** How much human babysitting the session needed to stay on track. */
export type HumanHandlingLevel =
  | "none"
  | "light"
  | "moderate"
  | "heavy-babysitting"
  | "takeover";

export type HumanHandling = {
  level: HumanHandlingLevel;
  /** User turns after the first that steer, correct, clarify or unblock the agent. */
  steeringTurns: number;
  correctionTurns: number;
  clarificationTurns: number;
  /** Authoritative turn count from the dashboard, not the model. */
  totalUserTurns: number;
  /** steeringTurns / follow-up turns (0–1), computed by code. */
  steeringRatio: number;
  summary: string;
};

/** What a babysitting human actually told the agent mid-session. */
export type HumanInterventionType =
  | "correction"
  | "clarification"
  | "redirect"
  | "new-requirement"
  | "unblock"
  | "answer-to-agent-question"
  | "stop-or-retry";

export type HumanIntervention = {
  /** 1-based turn number of the human turn (Turn 01 is the original brief). */
  turn: number;
  type: HumanInterventionType;
  /** What the human told the agent, paraphrased in one short sentence. */
  toldAgent: string;
  /** What the agent had missed or got wrong that made the human step in. */
  why: string;
  /** What the agent changed afterwards (or "nothing changed"). */
  effect: string;
};

/** Categories a miss can fall into — one per missing item. */
export type MissingCategory =
  | "missed-requirement"
  | "misunderstood-instruction"
  | "wrong-approach"
  | "incomplete-implementation"
  | "no-verification"
  | "broken-result"
  | "tool-or-command-error"
  | "edge-case-or-quality"
  | "scope-creep"
  | "communication"
  | "other";

export type MissingSeverity = "blocker" | "major" | "minor";

export type MissingItem = {
  item: string;
  category: MissingCategory;
  /** Root cause: why the agent missed this, grounded in the transcript. */
  rootCause: string;
  severity: MissingSeverity;
  /** 1-based turn where the miss happened or became visible, if known. */
  evidenceTurn: number | null;
};

/** A concrete pipeline tweak that prevents a class of miss from recurring. */
export type PipelineFix = {
  /** The missing category (or "general") this fix addresses. */
  forCategory: MissingCategory | "general";
  fix: string;
  prevents: string;
};

export type AnalysisReport = {
  outcome: AnalysisOutcome;
  outcomeLine: string;
  /** Q1: did the session match the exact requirements? */
  requirements: RequirementsReport;
  /** Q2: how much human handling / babysitting was required? */
  humanHandling: HumanHandling;
  /** Q6: what the babysitting human told the agent, turn by turn. */
  humanInterventions: HumanIntervention[];
  done: string[];
  /** Q3 + Q4: what was missed, categorized, with the root cause of each miss. */
  missing: MissingItem[];
  /**
   * Root causes as a flat list, parallel to `missing`.
   * Kept for backwards compatibility; the UI shows rootCause inside each item.
   */
  why: string[];
  cost: {
    tokens: number;
    timeMs: number;
    corrections: number;
    retries: number;
    notes: string;
  };
  score: {
    requirementsMet: number;
    requirementsTotal: number;
    testsPassed: number | null;
    testsTotal: number | null;
    corrections: number;
    value: number;
    formula: string;
  };
  /** Q5: tweaks to the pipeline (prompt / skill / context / verification) per error class. */
  pipelineFixes: PipelineFix[];
  /** The single highest-leverage fix. Kept for backwards compatibility. */
  improvement: string;
};

export type AnalysisMetrics = {
  turns: number;
  inputTokens: number;
  cacheTokens: number;
  outputTokens: number;
  totalTokens: number;
  /** Sum of known turn wall times only. */
  wallTimeMs: number | null;
  unknownWallTurns?: number;
  sessionSpanMs?: number | null;
  betweenTurnsMs?: number | null;
  toolCalls: number;
  errorTurns: number;
  canceledTurns: number;
};

export type AnalysisUsage = {
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
};

export type SessionAnalysis = {
  conversationId: string;
  model: string;
  createdAt: string;
  report: AnalysisReport;
  metrics: AnalysisMetrics;
  usage: AnalysisUsage | null;
};

