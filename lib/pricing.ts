// Central model pricing table (USD per 1M tokens).
// Update here once and every new turn is priced the same way, regardless of harness.
// Order matters: first match wins.

export type ModelPrice = {
  match: RegExp;
  input: number;
  cacheRead: number;
  output: number;
};

export const PRICING: ModelPrice[] = [
  { match: /claude.*opus/i, input: 15, cacheRead: 1.5, output: 75 },
  { match: /claude.*sonnet/i, input: 3, cacheRead: 0.3, output: 15 },
  { match: /claude.*haiku/i, input: 0.8, cacheRead: 0.08, output: 4 },
  { match: /gpt-5.*codex|codex/i, input: 1.25, cacheRead: 0.125, output: 10 },
  { match: /gpt-5/i, input: 1.25, cacheRead: 0.125, output: 10 },
  { match: /gpt-4o/i, input: 2.5, cacheRead: 1.25, output: 10 },
  { match: /gemini.*flash/i, input: 0.3, cacheRead: 0.03, output: 2.5 },
  { match: /gemini/i, input: 2, cacheRead: 0.2, output: 12 },
];

export type TokenTriple = { input: number; cacheRead: number; output: number };

export function priceFor(model: string | null | undefined): ModelPrice | null {
  if (!model) return null;
  return PRICING.find((p) => p.match.test(model)) ?? null;
}

/** Returns null when the model is unknown, so we never invent a cost. */
export function estimateCostUsd(
  model: string | null | undefined,
  tokens: TokenTriple,
): number | null {
  const price = priceFor(model);
  if (!price) return null;
  const cost =
    (tokens.input / 1_000_000) * price.input +
    (tokens.cacheRead / 1_000_000) * price.cacheRead +
    (tokens.output / 1_000_000) * price.output;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
