import React from "react";
import { AlertCircle, RotateCw } from "lucide-react";
import { Button } from "./Button";

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  offline?: boolean;
}

export function ErrorState({
  title,
  message,
  onRetry,
  offline = false,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] rounded-[8px] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          className="w-5 h-5 text-[var(--status-critical)] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="space-y-0.5">
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {title || (offline ? "Backend API is unreachable" : "Something went wrong")}
          </div>
          <p className="text-sm text-[var(--text-secondary)]">{message}</p>
          {offline && (
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Check that the FastAPI server is running on{" "}
              <code className="font-code px-1 py-0.5 bg-[var(--bg-surface)] rounded-[4px] border border-[var(--border-default)]">
                http://localhost:8000
              </code>
              .
            </p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}
