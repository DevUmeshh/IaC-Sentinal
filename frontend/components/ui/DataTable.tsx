import React from "react";

export function DataTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full overflow-x-auto border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)]">
      <table className="w-full text-left border-collapse text-[length:var(--text-sm)]">
        {children}
      </table>
    </div>
  );
}

export function DataTableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="bg-[var(--color-subtle)] border-b border-[var(--color-border)] text-[length:var(--text-xs)] font-medium text-[var(--color-text-muted)]">
      {children}
    </thead>
  );
}

export function DataTableTh({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th
      className={`px-[var(--space-3)] py-[var(--space-2)] whitespace-nowrap ${
        align === "right" ? "text-right" : "text-left"
      }`}
    >
      {children}
    </th>
  );
}

export function DataTableTd({
  children,
  align = "left",
  className = "",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <td
      className={`px-[var(--space-3)] py-[var(--space-2)] border-b border-[var(--color-border)] ${
        align === "right" ? "text-right" : "text-left"
      } ${className}`}
    >
      {children}
    </td>
  );
}
