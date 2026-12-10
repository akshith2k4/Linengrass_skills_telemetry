"use client";

import { useSyncExternalStore } from "react";
import { formatDateTime, formatTimeRange } from "@/lib/format";

/**
 * Timestamps must render in the VIEWER's timezone, but this dashboard is
 * server-rendered (the server usually runs in UTC). So the server snapshot
 * is a placeholder and the real local time is formatted after hydration —
 * never the server's zone masquerading as local time.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function LocalDateTime({
  value,
  className,
}: {
  value: string | null | undefined;
  className?: string;
}) {
  const hydrated = useHydrated();
  if (!value) return <span className={className}>–</span>;
  return (
    <time dateTime={value} className={className} title={value}>
      {hydrated ? formatDateTime(value) : "–"}
    </time>
  );
}

export function LocalTimeRange({
  start,
  end,
  className,
}: {
  /** Turn start (already resolved server-side; null when unknown). */
  start: string | null | undefined;
  /** Turn end — the hook's `timestamp`. */
  end: string | null | undefined;
  className?: string;
}) {
  const hydrated = useHydrated();
  if (!end) return <span className={className}>–</span>;
  return (
    <time dateTime={end} className={className} title={`${start ?? "?"} → ${end}`}>
      {hydrated ? formatTimeRange(start, end) : "–"}
    </time>
  );
}
