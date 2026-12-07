"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { FilterOptions, Filters } from "@/lib/types";

const RANGES = [7, 14, 30, 90];

export function FilterBar({ filters, options }: { filters: Filters; options: FilterOptions }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const ranges = RANGES.includes(filters.days)
    ? RANGES
    : [...RANGES, filters.days].sort((a, b) => a - b);

  function apply(next: Partial<Filters>) {
    const merged = { ...filters, ...next };
    const params = new URLSearchParams();
    params.set("days", String(merged.days));
    if (merged.user) params.set("user", merged.user);
    if (merged.repo) params.set("repo", merged.repo);
    if (merged.harness) params.set("harness", merged.harness);
    startTransition(() => router.push(`/?${params.toString()}`, { scroll: false }));
  }

  const hasFilters =
    Boolean(filters.user || filters.repo || filters.harness) || filters.days !== 14;

  return (
    <div className={`filters${pending ? " is-pending" : ""}`} aria-busy={pending}>
      <label className="filter-field">
        <span>Window</span>
        <select
          className="filter-select"
          value={String(filters.days)}
          onChange={(e) => apply({ days: Number(e.target.value) })}
        >
          {ranges.map((days) => (
            <option key={days} value={days}>
              {days} days
            </option>
          ))}
        </select>
      </label>

      <label className="filter-field">
        <span>Developer</span>
        <select
          className="filter-select"
          value={filters.user}
          onChange={(e) => apply({ user: e.target.value })}
        >
          <option value="">All developers</option>
          {options.users.map((user) => (
            <option key={user} value={user}>
              {user}
            </option>
          ))}
        </select>
      </label>

      <label className="filter-field">
        <span>Repo</span>
        <select
          className="filter-select"
          value={filters.repo}
          onChange={(e) => apply({ repo: e.target.value })}
        >
          <option value="">All repos</option>
          {options.repos.map((repo) => (
            <option key={repo} value={repo}>
              {repo}
            </option>
          ))}
        </select>
      </label>

      <label className="filter-field">
        <span>Harness</span>
        <select
          className="filter-select"
          value={filters.harness}
          onChange={(e) => apply({ harness: e.target.value })}
        >
          <option value="">All harnesses</option>
          {options.harnesses.map((harness) => (
            <option key={harness} value={harness}>
              {harness}
            </option>
          ))}
        </select>
      </label>

      {hasFilters ? (
        <a className="filter-reset" href="/">
          Reset
        </a>
      ) : null}
    </div>
  );
}
