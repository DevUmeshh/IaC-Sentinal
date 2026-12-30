import React from "react";
import { Button } from "./Button";

interface ErrorStateProps {
  title?: string;
  message: string;
  offline?: boolean;
  onRetry?: () => void;
}

export function ErrorState({
  title,
  message,
  offline = false,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] rounded-[var(--radius)] px-[var(--space-4)] py-[var(--space-3)] flex flex-wrap items-center justify-between gap-[var(--space-3)]"
    >
      <div className="space-y-[var(--space-1)] min-w-0">
        <p className="text-[length:var(--text-sm)] font-semibold text-[var(--color-danger)]">
          {title ?? (offline ? "API offline" : "Request failed")}
        </p>
        <p className="text-[length:var(--text-sm)] text-[var(--color-text)]">{message}</p>
        {offline && (
          <p className="text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
            Start the FastAPI backend on{" "}
            <code className="font-code text-[var(--color-text)]">http://localhost:8000</code>{" "}
            and retry.
          </p>
        )}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
