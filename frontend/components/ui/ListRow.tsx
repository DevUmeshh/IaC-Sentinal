import React from "react";

interface ListRowProps {
  selected?: boolean;
  onClick?: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
}

export function ListRow({
  selected = false,
  onClick,
  title,
  subtitle,
  meta,
  trailing,
}: ListRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`w-full text-left px-[var(--space-4)] py-[var(--space-3)] border-b border-[var(--color-border)] border-l-2 transition-colors cursor-pointer block ${
        selected
          ? "bg-[var(--color-accent-soft)] border-l-[var(--color-accent)]"
          : "bg-[var(--color-surface)] border-l-transparent hover:bg-[var(--color-hover)]"
      }`}
    >
      <div className="flex items-start justify-between gap-[var(--space-2)]">
        <div className="min-w-0 flex-1 space-y-[var(--space-1)]">
          <div className="text-[length:var(--text-sm)] font-medium text-[var(--color-text)] truncate">
            {title}
          </div>
          {subtitle && (
            <div className="text-[length:var(--text-xs)] text-[var(--color-text-muted)] truncate">
              {subtitle}
            </div>
          )}
          {meta && (
            <div className="flex flex-wrap items-center gap-x-[var(--space-3)] gap-y-[var(--space-1)] text-[length:var(--text-xs)]">
              {meta}
            </div>
          )}
        </div>
        {trailing && <div className="shrink-0">{trailing}</div>}
      </div>
    </button>
  );
}
