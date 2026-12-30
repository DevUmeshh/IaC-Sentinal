import React from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div className="bg-[var(--color-surface)] border-b border-[var(--color-border)]">
      <div className="app-container py-[var(--space-4)] flex flex-wrap items-center justify-between gap-[var(--space-3)]">
        <div className="min-w-0">
          <h1 className="text-[length:var(--text-lg)] font-semibold text-[var(--color-text)] leading-[var(--leading-tight)]">
            {title}
          </h1>
          {description && (
            <p className="text-[length:var(--text-sm)] text-[var(--color-text-muted)] mt-[var(--space-1)]">
              {description}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </div>
  );
}
