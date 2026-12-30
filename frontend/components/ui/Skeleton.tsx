import React from "react";

export function Skeleton({
  lines = 3,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className={`space-y-[var(--space-2)] ${className}`.trim()}
    >
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="h-[16px] rounded-[var(--radius)] bg-[var(--color-subtle)] animate-pulse"
          style={{ width: i === lines - 1 ? "65%" : "100%" }}
        />
      ))}
    </div>
  );
}
