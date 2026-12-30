import React from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="px-[var(--space-6)] py-[var(--space-8)] text-center space-y-[var(--space-2)]">
      <p className="text-[length:var(--text-base)] font-medium text-[var(--color-text)]">
        {title}
      </p>
      <p className="text-[length:var(--text-sm)] text-[var(--color-text-muted)] max-w-[420px] mx-auto">
        {description}
      </p>
      {action && <div className="pt-[var(--space-2)]">{action}</div>}
    </div>
  );
}
