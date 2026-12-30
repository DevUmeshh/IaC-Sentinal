import React from "react";
import { clsx } from "clsx";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx(
        "bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px]",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx(
        "px-5 py-4 border-b border-[var(--border-default)] flex items-center justify-between gap-4",
        className
      )}
      {...props}
    />
  );
}

export function TableContainer({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx("w-full overflow-x-auto", className)}>{children}</div>
  );
}
