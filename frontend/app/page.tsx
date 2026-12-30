"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { SplitPane } from "@/components/ui/SplitPane";
import { ListRow } from "@/components/ui/ListRow";
import { DiffViewer } from "@/components/ui/DiffViewer";
import { RiskLabel } from "@/components/ui/RiskLabel";
import { StatusText } from "@/components/ui/StatusText";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { fetchReports } from "@/lib/api";
import {
  formatRelativeTime,
  getRunStatusKey,
  type CanonicalStatus,
} from "@/lib/format";
import type { PipelineRunRecord } from "@/lib/types";

type QuickFilter = "all" | "drift" | "blocked" | "needs_review";

const FILTER_TABS: Array<{ id: QuickFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "drift", label: "Drift" },
  { id: "blocked", label: "Blocked" },
  { id: "needs_review", label: "Needs review" },
];

function matchesFilter(status: CanonicalStatus, filter: QuickFilter): boolean {
  if (filter === "all") return true;
  if (filter === "drift") return status === "drift" || status === "pr_created";
  return status === filter;
}

export default function OverviewPage() {
  const [reports, setReports] = useState<PipelineRunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<QuickFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      const data = await fetchReports();
      setReports(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load scan results.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        const data = await fetchReports();
        if (active) {
          setReports(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load scan results.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    run();
    const timer = setInterval(run, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const filtered = useMemo(
    () => reports.filter((r) => matchesFilter(getRunStatusKey(r), filter)),
    [reports, filter]
  );

  const selectedRun = useMemo(() => {
    if (selectedId) {
      const found = filtered.find((r) => r.id === selectedId);
      if (found) return found;
    }
    return filtered[0] ?? null;
  }, [filtered, selectedId]);

  const latest = reports[0];
  const latestSummary = () => {
    if (loading) return "Loading latest scan…";
    if (error && reports.length === 0) return "Unable to reach backend API.";
    if (!latest) return "No scans recorded yet.";
    const count = latest.drift_report?.total_resources_drifted ?? 0;
    const status = getRunStatusKey(latest);
    if (status === "in_sync") return "Latest scan is in sync.";
    if (status === "blocked") return `Latest scan blocked (${latest.plan_name}).`;
    if (status === "needs_review") return `Latest scan needs review (${latest.plan_name}).`;
    if (status === "failed") return `Latest scan failed (${latest.plan_name}).`;
    return `${count} ${count === 1 ? "resource differs" : "resources differ"} from your code in ${latest.plan_name}.`;
  };

  const countFor = (tab: QuickFilter) =>
    reports.filter((r) => matchesFilter(getRunStatusKey(r), tab)).length;

  const listPane = (
    <div className="flex flex-col">
      {/* Compact filter bar */}
      <div
        role="tablist"
        aria-label="Filter runs"
        className="flex items-center gap-[var(--space-1)] px-[var(--space-3)] py-[var(--space-2)] border-b border-[var(--color-border)] bg-[var(--color-subtle)] overflow-x-auto"
      >
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setFilter(tab.id);
                setSelectedId(null);
              }}
              className={`px-[var(--space-2)] py-[var(--space-1)] rounded-[var(--radius)] text-[length:var(--text-xs)] font-medium whitespace-nowrap cursor-pointer tabular-nums ${
                active
                  ? "bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)]"
                  : "text-[var(--color-text-muted)] border border-transparent hover:text-[var(--color-text)]"
              }`}
            >
              {tab.label} ({loading ? "–" : countFor(tab.id)})
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="p-[var(--space-4)] space-y-[var(--space-4)]">
          <Skeleton lines={2} />
          <Skeleton lines={2} />
          <Skeleton lines={2} />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={reports.length === 0 ? "No scans yet" : "No matching runs"}
          description={
            reports.length === 0
              ? "Run a scan to inspect Terraform drift and validation checks."
              : "Switch the filter above to view other runs."
          }
        />
      ) : (
        <div>
          {filtered.map((run) => {
            const statusKey = getRunStatusKey(run);
            const driftCount = run.drift_report?.total_resources_drifted ?? 0;
            return (
              <ListRow
                key={run.id}
                selected={selectedRun?.id === run.id}
                onClick={() => {
                  setSelectedId(run.id);
                  setMobileDetailOpen(true);
                }}
                title={
                  <span className="font-code text-[length:var(--text-xs)]">
                    {run.plan_name}
                  </span>
                }
                subtitle={
                  <span className="tabular-nums">
                    <span className="font-code">{run.id}</span>
                    {" · "}
                    {driftCount} {driftCount === 1 ? "resource" : "resources"}
                    {" · "}
                    {formatRelativeTime(run.created_at)}
                  </span>
                }
                meta={
                  <>
                    <StatusText status={statusKey} />
                    {run.drift_report && (
                      <RiskLabel risk={run.drift_report.overall_risk} />
                    )}
                  </>
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );

  const detailPane = loading ? (
    <div className="p-[var(--space-6)] space-y-[var(--space-4)]">
      <Skeleton lines={3} />
      <Skeleton lines={5} />
    </div>
  ) : !selectedRun ? (
    <EmptyState
      title="Select a run"
      description="Choose a scan from the list to inspect Code vs Cloud differences, validation checks, and AI explanation."
      action={
        <ButtonLink href="/pipeline" variant="primary" size="md">
          Run scan
        </ButtonLink>
      }
    />
  ) : (
    <DiffViewer run={selectedRun} showDetailLink />
  );

  return (
    <div className="flex-1 flex flex-col">
      <PageHeader
        title="Overview"
        description={latestSummary()}
        action={
          <ButtonLink href="/pipeline" variant="primary" size="md">
            Run scan
          </ButtonLink>
        }
      />

      {error && (
        <div className="app-container pt-[var(--space-4)]">
          <ErrorState
            offline
            message={error}
            onRetry={() => {
              setLoading(true);
              loadReports();
            }}
          />
        </div>
      )}

      <SplitPane
        list={listPane}
        detail={detailPane}
        listLabel="Recent scans"
        detailOpen={mobileDetailOpen}
        onBack={() => setMobileDetailOpen(false)}
        backLabel="Back to runs"
      />
    </div>
  );
}
