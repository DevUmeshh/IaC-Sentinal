import React from "react";
import { clsx } from "clsx";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        "rounded-[6px] bg-[var(--bg-subtle)] border border-[var(--border-default)] animate-pulse",
        className
      )}
    />
  );
}

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="p-5 space-y-3" aria-busy="true" aria-label="Loading data">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid grid-cols-12 gap-4 items-center">
          <Skeleton className="h-5 col-span-4" />
          <Skeleton className="h-5 col-span-2" />
          <Skeleton className="h-5 col-span-2" />
          <Skeleton className="h-5 col-span-2" />
          <Skeleton className="h-5 col-span-2" />
        </div>
      ))}
    </div>
  );
}
