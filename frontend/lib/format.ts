import type { JsonValue, PipelineRunRecord, RiskLevel } from "./types";

/**
 * Formats a Terraform attribute value into readable text (never "[object Object]").
 */
export function formatDiffValue(value: JsonValue | undefined): string {
  if (value === undefined) return "Not set";
  if (value === null) return "null";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function formatDiffValuePretty(value: JsonValue | undefined): string {
  if (value === undefined) return "Not set";
  if (value === null) return "null";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export type CanonicalStatus =
  | "drift"
  | "blocked"
  | "needs_review"
  | "pr_created"
  | "in_sync"
  | "failed"
  | "running"
  | "queued"
  | "skipped"
  | "pending"
  | "pass"
  | "not_run";

/**
 * Maps a PipelineRunRecord into the single canonical UI status label.
 * Vocabulary: "Drift", "Blocked", "Needs review", "PR created", "In sync", "Failed".
 */
export function getRunStatusKey(run: PipelineRunRecord): CanonicalStatus {
  const s = run.status.toUpperCase();
  if (s === "QUARANTINED" || s === "BLOCKED") return "blocked";
  if (s === "NEEDS_HUMAN_REVIEW") return "needs_review";
  if (s === "NO_DRIFT") return "in_sync";
  if (s === "FAILED") return "failed";
  if (s === "RUNNING") return "running";
  if (s === "QUEUED") return "queued";
  if (s === "SUCCESS") {
    if (run.pr_result?.action === "CREATED_PR") return "pr_created";
    if (run.pr_result?.action === "SUPPRESSED_DUPLICATE") return "pr_created";
    return "drift";
  }
  return "pending";
}

export function getStageStatusKey(status: string): CanonicalStatus {
  switch (status.toUpperCase()) {
    case "COMPLETED":
    case "PASS":
      return "pass";
    case "QUARANTINED":
    case "BLOCKED":
      return "blocked";
    case "NEEDS_HUMAN_REVIEW":
      return "needs_review";
    case "FAILED":
    case "FAIL":
      return "failed";
    case "RUNNING":
      return "running";
    case "QUEUED":
      return "queued";
    case "SKIPPED":
      return "skipped";
    case "NOT_RUN":
      return "not_run";
    case "NO_DRIFT":
      return "in_sync";
    case "CREATED_PR":
    case "PR_CREATED":
      return "pr_created";
    case "SUCCESS":
      return "drift";
    default:
      return "pending";
  }
}

export function formatStatusLabel(status: CanonicalStatus | string): string {
  const key = (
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

  switch (key) {
    case "drift":
      return "Drift";
    case "blocked":
      return "Blocked";
    case "needs_review":
      return "Needs review";
    case "pr_created":
      return "PR created";
    case "in_sync":
      return "In sync";
    case "failed":
      return "Failed";
    case "running":
      return "Running";
    case "queued":
      return "Queued";
    case "skipped":
      return "Skipped";
    case "pass":
      return "Pass";
    case "not_run":
      return "Not run";
    default:
      return "Pending";
  }
}

export function formatRiskLabel(risk: RiskLevel | string): string {
  switch (risk.toUpperCase()) {
    case "CRITICAL":
      return "Critical";
    case "HIGH":
      return "High";
    case "MEDIUM":
      return "Medium";
    case "LOW":
      return "Low";
    default:
      return risk;
  }
}

export function formatActionLabel(actions: string[]): string {
  if (!actions || actions.length === 0) return "No change";
  const key = actions.join("+");
  if (key === "delete+create" || key === "create+delete") return "Replace";
  if (key === "update") return "Update";
  if (key === "delete") return "Delete";
  if (key === "create") return "Create";
  return actions.join(", ");
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export function formatRunDuration(createdAt: string, completedAt?: string): string {
  if (!completedAt) return "—";
  const start = Date.parse(createdAt);
  const end = Date.parse(completedAt);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return "—";
  return formatDurationMs(end - start);
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeTime(iso: string): string {
  const ms = Date.now() - Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const secs = Math.round(ms / 1000);
  if (secs < 60) return "Just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}
