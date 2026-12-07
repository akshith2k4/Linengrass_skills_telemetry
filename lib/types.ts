export type Filters = {
  days: number;
  user: string;
  repo: string;
  harness: string;
};

export type Summary = {
  runs: number;
  users: number;
  repos: number;
  avgWallMs: number | null;
  turnTokens: number;
  avgTurnTokens: number | null;
  inputTokens: number;
  cacheTokens: number;
  outputTokens: number;
  cost: number;
  pricedRuns: number;
  clean: number;
  canceled: number;
  errors: number;
  untagged: number;
  lastSeen: string | null;
};

export type DayCount = { day: string; runs: number };

export type SkillRow = {
  skill: string;
  runs: number;
  avgWallMs: number | null;
  avgTokens: number | null;
  avgTools: number | null;
  cleanPct: number;
  lastSeen: string | null;
};

export type HarnessRow = {
  harness: string;
  runs: number;
  users: number;
  avgWallMs: number | null;
  avgTokens: number | null;
  inputTokens: number;
  cacheTokens: number;
  outputTokens: number;
  cleanPct: number;
};

export type DeveloperRow = {
  user: string;
  runs: number;
  repos: number;
  avgWallMs: number | null;
  tokens: number;
  cleanPct: number;
  lastSeen: string | null;
  topSkill: string | null;
};

export type RepoRow = {
  repo: string;
  runs: number;
  users: number;
  avgWallMs: number | null;
  tokens: number;
  cleanPct: number;
  lastSeen: string | null;
};

export type TurnRow = {
  id: string;
  createdAt: string;
  user: string;
  harness: string;
  repo: string | null;
  skills: string[];
  wallTimeMs: number | null;
  tokens: number;
  toolCalls: number;
  prompt: string | null;
  conversationId: string;
  terminationReason: string | null;
};

export type FilterOptions = {
  users: string[];
  repos: string[];
  harnesses: string[];
};

export type DashboardData = {
  summary: Summary;
  daily: DayCount[];
  skills: SkillRow[];
  harnesses: HarnessRow[];
  developers: DeveloperRow[];
  repos: RepoRow[];
  slowest: TurnRow[];
  latest: TurnRow[];
};
