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

