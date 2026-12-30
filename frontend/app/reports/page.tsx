"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  DataTable,
  DataTableHead,
  DataTableTd,
  DataTableTh,
} from "@/components/ui/DataTable";
import { RiskLabel } from "@/components/ui/RiskLabel";
import { StatusText } from "@/components/ui/StatusText";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { deleteReport, fetchReports } from "@/lib/api";
import {
  formatRunDuration,
  formatTimestamp,
  getRunStatusKey,
} from "@/lib/format";
import type { PipelineRunRecord } from "@/lib/types";

const RISK_ORDER: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function RunHistoryContent() {
  const params = useSearchParams();
  const [reports, setReports] = useState<PipelineRunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState(params.get("risk") || "ALL");
  const [statusFilter, setStatusFilter] = useState(params.get("status") || "ALL");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "risk">("newest");

  const [deleteTarget, setDeleteTarget] = useState<PipelineRunRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      setError(null);
      setReports(await fetchReports());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load run history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchReports()
      .then((data) => {
        if (active) {
          setReports(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load run history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = reports.filter((r) => {
      const statusKey = getRunStatusKey(r);
      const matchRisk = riskFilter === "ALL" || r.drift_report?.overall_risk === riskFilter;
      const matchStatus = statusFilter === "ALL" || statusKey === statusFilter;
      const matchQ =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.plan_name.toLowerCase().includes(q) ||
        (r.drift_report?.fingerprint || "").toLowerCase().includes(q);
      return matchRisk && matchStatus && matchQ;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "oldest") return Date.parse(a.created_at) - Date.parse(b.created_at);
      if (sortBy === "risk") {
        const ra = RISK_ORDER[a.drift_report?.overall_risk || ""] || 0;
        const rb = RISK_ORDER[b.drift_report?.overall_risk || ""] || 0;
        if (rb !== ra) return rb - ra;
      }
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });
  }, [reports, query, riskFilter, statusFilter, sortBy]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteReport(deleteTarget.id);
      setReports((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Delete failed.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const controlClass =
    "px-[var(--space-2)] py-[var(--space-1)] min-h-[32px] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[length:var(--text-xs)] text-[var(--color-text)]";

  return (
    <div className="flex-1 flex flex-col">
      <PageHeader
        title="Run history"
        description={`${reports.length} ${reports.length === 1 ? "run" : "runs"} stored locally.`}
        action={
          <ButtonLink href="/pipeline" variant="primary" size="md">
            Run scan
          </ButtonLink>
        }
      />

      <div className="app-container py-[var(--space-4)] space-y-[var(--space-3)]">
        {error && (
          <ErrorState
            offline
            message={error}
            onRetry={() => {
              setLoading(true);
              loadReports();
            }}
          />
        )}
        {deleteError && <ErrorState title="Delete failed" message={deleteError} />}

        {/* Compact inline toolbar */}
        <div className="flex flex-wrap items-center gap-[var(--space-2)]">
          <input
            type="search"
            aria-label="Search runs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search run ID, plan, or fingerprint"
            className={`${controlClass} flex-1 min-w-[220px] max-w-[360px]`}
          />

          <select
            aria-label="Filter by risk"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className={controlClass}
          >
            <option value="ALL">All risks</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={controlClass}
          >
            <option value="ALL">All statuses</option>
            <option value="drift">Drift</option>
            <option value="pr_created">PR created</option>
            <option value="blocked">Blocked</option>
            <option value="needs_review">Needs review</option>
            <option value="in_sync">In sync</option>
            <option value="failed">Failed</option>
          </select>

          <select
            aria-label="Sort runs"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "risk")}
            className={controlClass}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="risk">Highest risk</option>
          </select>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setLoading(true);
              loadReports();
            }}
          >
            Refresh
          </Button>
        </div>

        {/* One dense table — no cards */}
        {loading ? (
          <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] p-[var(--space-4)]">
            <Skeleton lines={6} />
          </div>
        ) : reports.length === 0 ? (
          <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)]">
            <EmptyState
              title="No runs yet"
              description="Run your first Terraform scan to populate history."
              action={
                <ButtonLink href="/pipeline" variant="primary" size="md">
                  Run scan
                </ButtonLink>
              }
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)]">
            <EmptyState
              title="No matching runs"
              description="Clear search or change the risk and status filters."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setRiskFilter("ALL");
                    setStatusFilter("ALL");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          </div>
        ) : (
          <DataTable>
            <DataTableHead>
              <tr>
                <DataTableTh>Run ID</DataTableTh>
                <DataTableTh>Plan</DataTableTh>
                <DataTableTh>Status</DataTableTh>
                <DataTableTh>Risk</DataTableTh>
                <DataTableTh>Resources</DataTableTh>
                <DataTableTh>AI mode</DataTableTh>
                <DataTableTh>Duration</DataTableTh>
                <DataTableTh>Started</DataTableTh>
                <DataTableTh align="right">Actions</DataTableTh>
              </tr>
            </DataTableHead>
            <tbody>
              {filtered.map((run) => {
                const statusKey = getRunStatusKey(run);
                return (
                  <tr
                    key={run.id}
                    className="hover:bg-[var(--color-hover)] transition-colors"
                  >
                    <DataTableTd className="font-code text-[length:var(--text-xs)] whitespace-nowrap">
                      <Link
                        href={`/reports/${run.id}`}
                        className="text-[var(--color-accent)] hover:underline font-medium"
                      >
                        {run.id}
                      </Link>
                    </DataTableTd>
                    <DataTableTd className="font-code text-[length:var(--text-xs)] text-[var(--color-text)] max-w-[220px] truncate">
                      {run.plan_name}
                    </DataTableTd>
                    <DataTableTd>
                      <StatusText status={statusKey} />
                    </DataTableTd>
                    <DataTableTd>
                      {run.drift_report ? (
                        <RiskLabel risk={run.drift_report.overall_risk} />
                      ) : (
                        <span className="text-[var(--color-text-muted)]">—</span>
                      )}
                    </DataTableTd>
                    <DataTableTd className="tabular-nums text-[length:var(--text-xs)]">
                      {run.drift_report?.total_resources_drifted ?? 0}
                    </DataTableTd>
                    <DataTableTd className="text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
                      {run.llm_provider === "mock" ? "Simulated" : run.llm_provider}
                    </DataTableTd>
                    <DataTableTd className="tabular-nums font-code text-[length:var(--text-xs)] text-[var(--color-text-muted)] whitespace-nowrap">
                      {formatRunDuration(run.created_at, run.completed_at)}
                    </DataTableTd>
                    <DataTableTd className="tabular-nums text-[length:var(--text-xs)] text-[var(--color-text-muted)] whitespace-nowrap">
                      {formatTimestamp(run.created_at)}
                    </DataTableTd>
                    <DataTableTd align="right" className="whitespace-nowrap">
                      <div className="inline-flex items-center gap-[var(--space-2)]">
                        <Link
                          href={`/reports/${run.id}`}
                          className="text-[length:var(--text-xs)] font-medium text-[var(--color-accent)] hover:underline"
                        >
                          Open
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(run)}
                          aria-label={`Delete ${run.id}`}
                          className="text-[length:var(--text-xs)] font-medium text-[var(--color-danger)] hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </DataTableTd>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </div>

      <Dialog
        open={Boolean(deleteTarget)}
        title="Delete run?"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.id} (${deleteTarget.plan_name}) from run history?`
            : ""
        }
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function RunHistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="app-container py-[var(--space-6)]">
          <Skeleton lines={6} />
        </div>
      }
    >
      <RunHistoryContent />
    </Suspense>
  );
}
