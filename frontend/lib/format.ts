import type { JsonValue, RiskLevel } from "./types";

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

export function formatStatusLabel(status: string): string {
  switch (status.toUpperCase()) {
    case "SUCCESS":
      return "Completed";
    case "NO_DRIFT":
      return "In sync";
    case "QUARANTINED":
      return "Quarantined";
    case "BLOCKED":
      return "Blocked";
    case "NEEDS_HUMAN_REVIEW":
      return "Needs human review";
    case "FAILED":
      return "Failed";
    case "RUNNING":
      return "Running";
    case "QUEUED":
      return "Queued";
    case "COMPLETED":
      return "Completed";
    case "SKIPPED":
      return "Skipped";
    case "PENDING":
      return "Pending";
    default:
      return status;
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
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}
