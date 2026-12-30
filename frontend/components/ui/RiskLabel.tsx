import React from "react";
import type { RiskLevel } from "@/lib/types";
import { formatRiskLabel } from "@/lib/format";

export function RiskLabel({ risk }: { risk: RiskLevel | string }) {
  const upper = risk.toUpperCase();
  const colorClass =
    upper === "CRITICAL" || upper === "HIGH"
      ? "text-[var(--color-danger)]"
      : upper === "MEDIUM"
      ? "text-[var(--color-warn)]"
      : "text-[var(--color-ok)]";

  const dotClass =
    upper === "CRITICAL" || upper === "HIGH"
      ? "bg-[var(--color-danger)]"
      : upper === "MEDIUM"
      ? "bg-[var(--color-warn)]"
      : "bg-[var(--color-ok)]";

  return (
    <span
      className={`inline-flex items-center gap-[var(--space-1)] text-[length:var(--text-xs)] font-medium whitespace-nowrap ${colorClass}`}
    >
      <span aria-hidden="true" className={`w-[6px] h-[6px] rounded-[1px] shrink-0 ${dotClass}`} />
      <span>{formatRiskLabel(risk)}</span>
    </span>
  );
}
