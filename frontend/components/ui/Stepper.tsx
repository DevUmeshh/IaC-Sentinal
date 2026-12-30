"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Loader2,
  MinusCircle,
  XCircle,
} from "lucide-react";
import { Badge } from "./Badge";
import { formatDurationMs } from "@/lib/format";

export interface StepItem {
  id: number;
  title: string;
  description: string;
  status:
    | "pending"
    | "running"
    | "completed"
    | "failed"
    | "quarantined"
    | "blocked"
    | "skipped";
  message?: string;
  durationMs?: number;
  logs?: string[];
}

export function Stepper({ steps }: { steps: StepItem[] }) {
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const toggle = (id: number) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderIcon = (status: StepItem["status"]) => {
    switch (status) {
      case "completed":
        return (
          <CheckCircle2
            className="w-5 h-5 text-[var(--status-sync)] shrink-0"
            aria-hidden="true"
          />
        );
      case "running":
        return (
          <Loader2
            className="w-5 h-5 text-[var(--action-primary)] animate-spin shrink-0"
            aria-hidden="true"
          />
        );
      case "quarantined":
      case "blocked":
        return (
          <AlertTriangle
            className="w-5 h-5 text-[var(--status-warning)] shrink-0"
            aria-hidden="true"
          />
        );
      case "failed":
        return (
          <XCircle
            className="w-5 h-5 text-[var(--status-critical)] shrink-0"
            aria-hidden="true"
          />
        );
      case "skipped":
        return (
          <MinusCircle
            className="w-5 h-5 text-[var(--text-muted)] shrink-0"
            aria-hidden="true"
          />
        );
      default:
        return (
          <Circle
            className="w-5 h-5 text-[var(--border-strong)] shrink-0"
            aria-hidden="true"
          />
        );
    }
  };

  return (
    <ol className="divide-y divide-[var(--border-default)]">
      {steps.map((step) => {
        const hasLogs = Boolean(step.logs && step.logs.length > 0);
        const isOpen = Boolean(expanded[step.id]);

        return (
          <li key={step.id} className="px-5 py-4 space-y-2">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5">{renderIcon(step.status)}</div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {step.id}. {step.title}
                    </span>
                    <Badge variant="status" status={step.status} size="sm" />
                  </div>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {step.description}
                  </p>
                  {step.message && (
                    <p className="text-xs text-[var(--text-primary)] pt-1 break-words">
                      {step.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {typeof step.durationMs === "number" && (
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums font-code">
                    {formatDurationMs(step.durationMs)}
                  </span>
                )}
              </div>
            </div>

            {hasLogs && (
              <div className="pl-8">
                <button
                  type="button"
                  onClick={() => toggle(step.id)}
                  aria-expanded={isOpen}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isOpen ? "Hide logs" : "View logs"} ({step.logs!.length})
                  </span>
                </button>
                {isOpen && (
                  <pre className="mt-2 p-3 rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-default)] font-code text-xs text-[var(--text-secondary)] overflow-x-auto max-h-56 leading-relaxed">
                    {step.logs!.join("\n")}
                  </pre>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
