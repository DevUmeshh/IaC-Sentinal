import React from "react";
import { formatStatusLabel, getStageStatusKey, type CanonicalStatus } from "@/lib/format";

export function StatusText({
  status,
  label,
}: {
  status: CanonicalStatus | string;
  label?: string;
}) {
  const key: CanonicalStatus = (
    [
      "drift",
      "blocked",
      "needs_review",
      "pr_created",
      "in_sync",
      "failed",
      "running",
      "queued",
      "skipped",
      "pending",
      "pass",
      "not_run",
    ].includes(status)
      ? status
      : getStageStatusKey(status)
  ) as CanonicalStatus;

  const colorClass =
    key === "in_sync" || key === "pass" || key === "pr_created"
      ? "text-[var(--color-ok)]"
      : key === "blocked" || key === "failed"
      ? "text-[var(--color-danger)]"
      : key === "needs_review" || key === "drift"
      ? "text-[var(--color-warn)]"
      : key === "running" || key === "queued"
      ? "text-[var(--color-accent)]"
      : "text-[var(--color-text-muted)]";

  return (
    <span className={`inline-flex items-center text-[length:var(--text-xs)] font-medium whitespace-nowrap ${colorClass}`}>
      {label ?? formatStatusLabel(key)}
    </span>
  );
}
