import React from "react";
import { Button } from "./Button";

interface SplitPaneProps {
  list: React.ReactNode;
  detail: React.ReactNode;
  listLabel?: string;
  detailOpen: boolean;
  onBack?: () => void;
  backLabel?: string;
}

export function SplitPane({
  list,
  detail,
  listLabel = "Items",
  detailOpen,
  onBack,
  backLabel = "Back",
}: SplitPaneProps) {
  return (
    <div className="app-container flex-1 flex flex-col py-[var(--space-4)]">
      <div className="split-pane-grid flex-1 border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] overflow-hidden">
        {/* Left list pane */}
        <section
          aria-label={listLabel}
          className={`${
            detailOpen ? "hidden lg:block" : "block"
          } lg:border-r border-[var(--color-border)] bg-[var(--color-surface)] min-w-0`}
        >
          {list}
        </section>

        {/* Right detail pane */}
        <section
          aria-label="Details"
          className={`${detailOpen ? "block" : "hidden lg:block"} min-w-0 bg-[var(--color-surface)]`}
        >
          {onBack && (
            <div className="lg:hidden px-[var(--space-4)] py-[var(--space-2)] border-b border-[var(--color-border)] bg-[var(--color-subtle)]">
              <Button variant="secondary" size="sm" onClick={onBack}>
                ← {backLabel}
              </Button>
            </div>
          )}
          {detail}
        </section>
      </div>
    </div>
  );
}
