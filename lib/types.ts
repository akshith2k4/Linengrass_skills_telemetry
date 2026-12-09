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
  totalWallMs: number | null;
  totalTokens: number;
  firstPrompt: string | null;
  lastStatus: string | null;
  startedAt: string;
  lastActiveAt: string;
};

export type SessionTurn = {
  id: string;
  createdAt: string;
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
  terminationReason: string | null;
};

export type FilterOptions = {
  users: string[];
  repos: string[];
  harnesses: string[];
};

export type AnalysisOutcome = "shipped" | "partial" | "failed";

export type AnalysisReport = {
  outcome: AnalysisOutcome;
  outcomeLine: string;
  done: string[];
  missing: string[];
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
  improvement: string;
};

export type AnalysisMetrics = {
  turns: number;
  inputTokens: number;
  cacheTokens: number;
  outputTokens: number;
  totalTokens: number;
  wallTimeMs: number | null;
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

