const KNOWN: Record<string, { label: string; tone: string }> = {
  NO_TOOL_CALL: { label: "clean", tone: "ok" },
  USER_CANCELED: { label: "canceled", tone: "warn" },
  ERROR: { label: "error", tone: "bad" },
};

export function StatusBadge({ reason }: { reason: string | null }) {
  const key = (reason ?? "").toUpperCase();
  const known = KNOWN[key];
  const label = known?.label ?? (reason ? reason.toLowerCase().replaceAll("_", " ") : "unknown");
  const tone = known?.tone ?? "muted";
  return (
    <span className={`badge badge-${tone}`} title={reason || "No termination reason reported"}>
      <span className="badge-dot" />
      {label}
    </span>
  );
}
