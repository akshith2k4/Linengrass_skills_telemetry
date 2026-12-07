import type { Filters } from "@/lib/types";

export type SearchParams = Record<string, string | string[] | undefined>;

export function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function parseFilters(sp: SearchParams): Filters {
  const rawDays = Number.parseInt(one(sp.days), 10);
  const days = Number.isFinite(rawDays) ? Math.min(365, Math.max(1, rawDays)) : 14;
  return {
    days,
    user: one(sp.user).slice(0, 200),
    repo: one(sp.repo).slice(0, 200),
    harness: one(sp.harness).slice(0, 100),
  };
}
