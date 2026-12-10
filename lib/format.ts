export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "–";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s < 10 ? s.toFixed(1) : Math.round(s)}s`;
  const m = Math.floor(s / 60);
  const rs = Math.round(s % 60);
  if (m < 60) return `${m}m ${String(rs).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, "0")}m`;
}

export function formatTokens(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "–";
  if (Math.abs(n) < 1000) return `${Math.round(n)}`;
  if (Math.abs(n) < 1_000_000) {
    const k = n / 1000;
    return `${k < 10 ? k.toFixed(2) : k < 100 ? k.toFixed(1) : Math.round(k)}k`;
  }
  const m = n / 1_000_000;
  return `${m < 10 ? m.toFixed(2) : m.toFixed(1)}M`;
}

export function formatPct(n: number | null | undefined, digits = 0): string {
  if (n == null || !Number.isFinite(n)) return "–";
  return `${n.toFixed(digits)}%`;
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "never";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "–";
  const diff = Math.max(0, Date.now() - then);
  const s = Math.floor(diff / 1000);
  if (s < 45) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  return `${mo}mo ago`;
}

function parseIso(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Full local date + time with seconds and zone name, e.g.
 * "Dec 10, 2026, 11:58:05 AM IST" for 2026-12-10T06:28:05Z in Asia/Kolkata.
 * `undefined` locale/zone = the viewer's browser zone when run on the client.
 *
 * Component options are used deliberately: combining dateStyle/timeStyle
 * with timeZoneName throws "Invalid option" in V8/Chrome, so the equivalent
 * medium date + medium time is spelled out field by field.
 */
export function formatDateTime(iso: string | null | undefined): string {
  const d = parseIso(iso);
  if (!d) return "–";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  }).format(d);
}

/** Local time with seconds and zone name, e.g. "11:58:05 AM IST". */
export function formatTime(iso: string | null | undefined): string {
  const d = parseIso(iso);
  if (!d) return "–";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  }).format(d);
}

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * "11:58:05 AM – 11:58:25 AM IST" for a turn start → end on the same local day;
 * full dates on both ends when the turn crosses local midnight.
 * A null start (unknown) degrades to the end time alone.
 */
export function formatTimeRange(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
): string {
  const end = parseIso(endIso);
  if (!end) return "–";
  const start = parseIso(startIso);
  if (!start || start.getTime() === end.getTime()) return formatTime(endIso);
  if (sameLocalDay(start, end)) {
    const startPart = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" }).format(start);
    return `${startPart} – ${formatTime(endIso)}`;
  }
  const startPart = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(start);
  return `${startPart} – ${formatDateTime(endIso)}`;
}

/**
 * Turn start per spec: explicit `turn_start_timestamp` when present, else
 * derived as end − wall_time_ms, else null (unknown — never guess the end).
 */
export function resolveTurnStartIso(
  timestampIso: string | null | undefined,
  turnStartIso: string | null | undefined,
  wallTimeMs: number | null | undefined,
): string | null {
  if (parseIso(turnStartIso)) return turnStartIso as string;
  const end = parseIso(timestampIso);
  if (!end) return null;
  if (wallTimeMs != null && Number.isFinite(wallTimeMs) && wallTimeMs >= 0) {
    return new Date(end.getTime() - wallTimeMs).toISOString();
  }
  return null;
}

export function shortId(id: string, length = 8): string {
  return id.length > length ? id.slice(0, length) : id;
}
