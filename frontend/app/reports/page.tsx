"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpDown,
  ExternalLink,
  GitPullRequest,
  History,
  Play,
  RotateCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, TableContainer } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { deleteReport, fetchReports } from "@/lib/api";
import { formatRunDuration, formatTimestamp } from "@/lib/format";
import type { PipelineRunRecord } from "@/lib/types";

const RISK_ORDER: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function RunHistoryContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") || "ALL";
  const initialRisk = searchParams.get("risk") || "ALL";

  const [reports, setReports] = useState<PipelineRunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState(initialRisk);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "risk">("newest");

  const [deleteTarget, setDeleteTarget] = useState<PipelineRunRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      setError(null);
      const data = await fetchReports();
      setReports(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load run history.");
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
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load run history.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteReport(deleteTarget.id);
      setReports((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete run.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = reports.filter((r) => {
      const matchRisk = riskFilter === "ALL" || r.drift_report?.overall_risk === riskFilter;
      const matchStatus = statusFilter === "ALL" || r.status === statusFilter;
      const matchSearch =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.plan_name.toLowerCase().includes(q) ||
        (r.drift_report?.fingerprint || "").toLowerCase().includes(q) ||
        (r.proposal?.summary || "").toLowerCase().includes(q);
      return matchRisk && matchStatus && matchSearch;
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
  }, [reports, riskFilter, statusFilter, searchQuery, sortBy]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Run history
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Search, filter, and inspect every previous drift scan and remediation attempt.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              setLoading(true);
              loadReports();
            }}
          >
            <RotateCw className="w-4 h-4" aria-hidden="true" />
            Refresh
          </Button>
          <ButtonLink href="/pipeline" variant="primary" size="md">
            <Play className="w-4 h-4" aria-hidden="true" />
            Run scan
          </ButtonLink>
        </div>
      </div>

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

      {deleteError && (
        <ErrorState title="Delete failed" message={deleteError} />
      )}

      {/* Search, Filter, Sort Controls */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 relative">
            <Search
              className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search runs"
              placeholder="Search run ID, plan name, or fingerprint…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="md:col-span-2">
            <label htmlFor="filter-risk" className="sr-only">
              Filter by risk
            </label>
            <select
              id="filter-risk"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
            >
              <option value="ALL">All risks</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="filter-status" className="sr-only">
              Filter by status
            </label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
            >
              <option value="ALL">All statuses</option>
              <option value="SUCCESS">Completed</option>
              <option value="NO_DRIFT">In sync</option>
              <option value="QUARANTINED">Quarantined</option>
              <option value="NEEDS_HUMAN_REVIEW">Needs human review</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5">
            <ArrowUpDown
              className="w-4 h-4 text-[var(--text-secondary)] shrink-0"
              aria-hidden="true"
            />
            <label htmlFor="sort-runs" className="sr-only">
              Sort runs
            </label>
            <select
              id="sort-runs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "risk")}
              className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="risk">Highest risk</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Runs Table */}
      <Card>
        {loading ? (
          <TableSkeleton rows={5} />
        ) : reports.length === 0 ? (
          <EmptyState
            icon={<History className="w-5 h-5" aria-hidden="true" />}
            title="No runs recorded yet"
            description="Run your first Terraform drift scan to start building history."
            action={
              <ButtonLink href="/pipeline" variant="primary" size="sm">
                Run scan
              </ButtonLink>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching runs"
            description="Try clearing your search query or adjusting the risk and status filters."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setRiskFilter("ALL");
                  setStatusFilter("ALL");
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <TableContainer>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border-default)] bg-[var(--bg-page)] text-xs font-medium text-[var(--text-secondary)]">
                  <th className="py-2.5 px-5">Run ID</th>
                  <th className="py-2.5 px-4">Plan</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Risk</th>
                  <th className="py-2.5 px-4">Drift</th>
                  <th className="py-2.5 px-4">Duration</th>
                  <th className="py-2.5 px-4">Started</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                    <td className="py-3 px-5 font-code text-xs sm:text-sm font-medium text-[var(--text-primary)] whitespace-nowrap">
                      <Link href={`/reports/${r.id}`} className="hover:underline">
                        {r.id}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-code text-xs text-[var(--text-secondary)] max-w-[200px] truncate">
                      {r.plan_name}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="status" status={r.status} size="sm" />
                    </td>
                    <td className="py-3 px-4">
                      {r.drift_report ? (
                        <Badge variant="risk" risk={r.drift_report.overall_risk} size="sm" />
                      ) : (
                        <span className="text-[var(--text-secondary)]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[var(--text-primary)]">
                      {r.drift_report?.total_resources_drifted ?? 0}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                      {formatRunDuration(r.created_at, r.completed_at)}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                      {formatTimestamp(r.created_at)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {r.pr_result?.pr_url &&
                          r.status === "SUCCESS" &&
                          r.pr_result.action !== "SIMULATED_PR" && (
                            <a
                              href={r.pr_result.pr_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open pull request for ${r.id}`}
                              className="p-1.5 rounded-[6px] text-[var(--action-primary)] hover:bg-[var(--bg-subtle)]"
                            >
                              <GitPullRequest className="w-4 h-4" aria-hidden="true" />
                              <span className="sr-only">
                                <ExternalLink className="w-3 h-3" />
                              </span>
                            </a>
                          )}
                        <Link
                          href={`/reports/${r.id}`}
                          className="text-sm font-medium text-[var(--action-primary)] hover:underline px-1.5"
                        >
                          Open
                        </Link>
                        <button
                          type="button"
                          aria-label={`Delete run ${r.id}`}
                          onClick={() => setDeleteTarget(r)}
                          className="p-1.5 rounded-[6px] text-[var(--text-secondary)] hover:text-[var(--status-critical)] hover:bg-[var(--status-critical-bg)] cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableContainer>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete scan run?"
        description={
          deleteTarget
            ? `This permanently removes ${deleteTarget.id} (${deleteTarget.plan_name}) from run history. This cannot be undone.`
            : ""
        }
        confirmLabel="Delete run"
        danger
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function RunHistoryPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <RunHistoryContent />
    </Suspense>
  );
}
