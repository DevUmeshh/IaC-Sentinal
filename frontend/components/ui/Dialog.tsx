"use client";

import React, { useEffect, useRef } from "react";
import { Button } from "./Button";

interface DialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function Dialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: DialogProps) {
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
      aria-describedby="dialog-description"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center p-[var(--space-4)]"
      style={{ backgroundColor: "var(--color-overlay)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] bg-[var(--color-surface)] border border-[var(--color-border-strong)] rounded-[var(--radius)] p-[var(--space-4)] space-y-[var(--space-4)]"
      >
        <div className="space-y-[var(--space-1)]">
          <h2
            id="dialog-title"
            className="text-[length:var(--text-md)] font-semibold text-[var(--color-text)]"
          >
            {title}
          </h2>
          <p
            id="dialog-description"
            className="text-[length:var(--text-sm)] text-[var(--color-text-muted)]"
          >
            {description}
          </p>
        </div>

        <div className="flex items-center justify-end gap-[var(--space-2)]">
          <Button
            ref={cancelRef}
            variant="secondary"
            size="sm"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            size="sm"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Working…" : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
