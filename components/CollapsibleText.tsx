"use client";

import { useState } from "react";

/** Texts longer than this get a collapsed preview with a Read more toggle. */
const COLLAPSE_THRESHOLD = 320;

/**
 * Long turn text (usually the user's prompt) collapses to a few lines with a
 * fade and a "Read more" button; expanding shows the full text in its own
 * scrollable area so one turn cannot take over the whole timeline.
 */
export function CollapsibleText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  if (text.length <= COLLAPSE_THRESHOLD) {
    return <div className={className}>{text}</div>;
  }
  return (
    <div>
      <div
        className={`${className ?? ""} collapsible-body${open ? " is-open" : ""}`}
      >
        {text}
      </div>
      <button
        type="button"
        className="read-more-btn"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Show less" : "Read more"}
      </button>
    </div>
  );
}
