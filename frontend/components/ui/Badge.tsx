import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  MinusCircle,
  ShieldAlert,
} from "lucide-react";
import { clsx } from "clsx";
import type { RiskLevel } from "@/lib/types";
import { formatRiskLabel, formatStatusLabel } from "@/lib/format";

interface BadgeProps {
  children?: React.ReactNode;
  variant?: "risk" | "status" | "neutral";
  risk?: RiskLevel;
  status?: string;
  size?: "sm" | "md";
  className?: string;
}

export function Badge({
  children,
  variant = "risk",
  risk,
  status,
  size = "sm",
  className,
}: BadgeProps) {
  let colors =
    "bg-[var(--status-neutral-bg)] text-[var(--text-secondary)] border-[var(--status-neutral-border)]";
  let icon: React.ReactNode = null;
  let label: React.ReactNode = children;

  if (variant === "risk" && risk) {
    label = children ?? formatRiskLabel(risk);
    switch (risk) {
      case "CRITICAL":
        colors =
          "bg-[var(--status-critical-bg)] text-[var(--status-critical)] border-[var(--status-critical-border)]";
        icon = <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
      case "HIGH":
        colors =
          "bg-[var(--status-critical-bg)] text-[var(--status-critical)] border-[var(--status-critical-border)]";
        icon = <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
      case "MEDIUM":
        colors =
          "bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning-border)]";
        icon = <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
      case "LOW":
        colors =
          "bg-[var(--status-sync-bg)] text-[var(--status-sync)] border-[var(--status-sync-border)]";
        icon = <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
    }
  } else if (status) {
    label = children ?? formatStatusLabel(status);
    switch (status.toUpperCase()) {
      case "SUCCESS":
      case "COMPLETED":
      case "NO_DRIFT":
      case "PASS":
        colors =
          "bg-[var(--status-sync-bg)] text-[var(--status-sync)] border-[var(--status-sync-border)]";
        icon = <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
      case "FAILED":
      case "UNSAFE":
      case "FAIL":
        colors =
          "bg-[var(--status-critical-bg)] text-[var(--status-critical)] border-[var(--status-critical-border)]";
        icon = <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
      case "QUARANTINED":
      case "BLOCKED":
      case "NEEDS_HUMAN_REVIEW":
        colors =
          "bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning-border)]";
        icon = <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
      case "RUNNING":
      case "QUEUED":
        colors =
          "bg-[var(--action-soft)] text-[var(--action-primary)] border-[var(--border-strong)]";
        icon = <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
      case "SKIPPED":
      case "NOT_RUN":
        colors =
          "bg-[var(--status-neutral-bg)] text-[var(--text-secondary)] border-[var(--status-neutral-border)]";
        icon = <MinusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
      default:
        icon = <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
        break;
    }
  }

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 font-medium border rounded-[6px] whitespace-nowrap",
        size === "sm" ? "text-xs px-2 py-0.5" : "text-sm px-2.5 py-1",
        colors,
        className
      )}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}
