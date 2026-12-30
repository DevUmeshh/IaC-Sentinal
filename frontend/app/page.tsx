"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  GitPullRequest,
  Play,
  ShieldAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardHeader, TableContainer } from "@/components/ui/Card";
import { CodeVsCloud } from "@/components/ui/CodeVsCloud";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { fetchReports } from "@/lib/api";
import {
  formatActionLabel,
  formatDiffValue,
  formatRelativeTime,
  formatTimestamp,
} from "@/lib/format";
import type { PipelineRunRecord } from "@/lib/types";

export default function OverviewPage() {
  const [reports, setReports] = useState<PipelineRunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    try {
      const data = await fetchReports();
      setReports(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load scan results."
      );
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
          setError(
            err instanceof Error ? err.message : "Could not load scan results."
          );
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

  // Use the latest completed/finished run as the CURRENT state (do NOT mix old runs)
  const latestRun =
    reports.find((r) =>
      ["SUCCESS", "NO_DRIFT", "QUARANTINED", "BLOCKED", "NEEDS_HUMAN_REVIEW", "FAILED"].includes(
        r.status
      )
    ) || reports[0];

  const latestResources = latestRun?.drift_report?.resources || [];
  const latestDriftCount = latestRun?.drift_report?.total_resources_drifted || 0;
  const latestHasDrift = Boolean(latestRun?.drift_report?.has_drift);

  const pendingApprovals = reports.filter(
    (r) =>
      r.status === "QUARANTINED" ||
      r.status === "BLOCKED" ||
      r.status === "NEEDS_HUMAN_REVIEW" ||
      (r.status === "SUCCESS" && r.pr_result?.action === "CREATED_PR")
  );
  const quarantinedCount = reports.filter(
    (r) => r.status === "QUARANTINED" || r.status === "BLOCKED"
  ).length;
  const needsReviewCount = reports.filter(
    (r) => r.status === "NEEDS_HUMAN_REVIEW"
  ).length;
  const openPrCount = reports.filter(
    (r) => r.pr_result?.action === "CREATED_PR"
  ).length;

  const statusHeadline = () => {
    if (loading) return "Checking latest scan…";
    if (error && reports.length === 0) return "Unable to load infrastructure status";
    if (!latestRun) return "No scans have been run yet";
    if (latestRun.status === "FAILED") {
      return `Latest scan failed (${latestRun.plan_name})`;
    }
    if (!latestHasDrift) {
      return "All checked resources match your Terraform code";
    }
    if (latestDriftCount === 1) {
      return "1 resource differs from your code";
    }
    return `${latestDriftCount} resources differ from your code`;
  };

  const statusTone =
    loading || !latestRun
      ? "neutral"
      : latestRun.status === "FAILED" ||
        latestRun.drift_report?.overall_risk === "CRITICAL" ||
        latestRun.drift_report?.overall_risk === "HIGH"
      ? "critical"
      : latestHasDrift
      ? "warning"
      : "sync";

  const bannerClasses =
    statusTone === "critical"
      ? "border-[var(--status-critical-border)] bg-[var(--status-critical-bg)]"
      : statusTone === "warning"
      ? "border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]"
      : statusTone === "sync"
      ? "border-[var(--status-sync-border)] bg-[var(--status-sync-bg)]"
      : "border-[var(--border-default)] bg-[var(--bg-surface)]";

  return (
    <div className="space-y-6">
      {/* Page Header: title + one primary action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Overview
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Current drift status from the most recent scan and items awaiting human approval.
          </p>
        </div>
        <ButtonLink href="/pipeline" variant="primary" size="md">
          <Play className="w-4 h-4" aria-hidden="true" />
          Run scan
        </ButtonLink>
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

      {/* Plain-English Status Summary Banner */}
      <section
        aria-label="Current drift status"
        className={`rounded-[8px] border px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${bannerClasses}`}
      >
        <div className="flex items-start gap-3">
          {statusTone === "sync" ? (
            <CheckCircle2
              className="w-5 h-5 text-[var(--status-sync)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          ) : statusTone === "critical" ? (
            <ShieldAlert
              className="w-5 h-5 text-[var(--status-critical)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          ) : statusTone === "warning" ? (
            <AlertTriangle
              className="w-5 h-5 text-[var(--status-warning)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          ) : null}

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-base font-semibold text-[var(--text-primary)]">
                {statusHeadline()}
              </p>
              {latestRun?.drift_report && latestHasDrift && (
                <Badge
                  variant="risk"
                  risk={latestRun.drift_report.overall_risk}
                  size="sm"
                />
              )}
              {latestRun && (
                <Badge variant="status" status={latestRun.status} size="sm" />
              )}
            </div>
            {latestRun && (
              <p className="text-sm text-[var(--text-secondary)]">
                Latest scan:{" "}
                <span className="font-code text-[var(--text-primary)]">
                  {latestRun.plan_name}
                </span>{" "}
                · {formatRelativeTime(latestRun.created_at)} (
                {latestRun.llm_provider === "mock" ? "Simulated AI" : latestRun.llm_provider})
              </p>
            )}
          </div>
        </div>

        {latestRun && (
          <ButtonLink href={`/reports/${latestRun.id}`} variant="secondary" size="sm">
            Inspect latest run
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </ButtonLink>
        )}
      </section>

      {/* Summary KPI Row (every number links to filtered details) */}
      <section aria-label="Summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href={latestRun ? `/reports/${latestRun.id}` : "/reports"}
          className="bg-[var(--bg-surface)] border border-[var(--border-default)] hover:border-[var(--border-strong)] rounded-[8px] p-5 transition-colors block"
        >
          <div className="text-sm text-[var(--text-secondary)]">Current drift</div>
          <div className="mt-2 text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
            {loading ? <Skeleton className="h-9 w-16" /> : latestDriftCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {latestRun ? "In latest scan" : "No scans yet"}
          </div>
        </Link>

        <Link
          href="/reports?status=QUARANTINED"
          className="bg-[var(--bg-surface)] border border-[var(--border-default)] hover:border-[var(--border-strong)] rounded-[8px] p-5 transition-colors block"
        >
          <div className="text-sm text-[var(--text-secondary)]">Quarantined</div>
          <div className="mt-2 text-3xl font-semibold text-[var(--status-critical)] tabular-nums">
            {loading ? <Skeleton className="h-9 w-16" /> : quarantinedCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            Blocked destructive changes
          </div>
        </Link>

        <Link
          href="/reports?status=NEEDS_HUMAN_REVIEW"
          className="bg-[var(--bg-surface)] border border-[var(--border-default)] hover:border-[var(--border-strong)] rounded-[8px] p-5 transition-colors block"
        >
          <div className="text-sm text-[var(--text-secondary)]">Pending review</div>
          <div className="mt-2 text-3xl font-semibold text-[var(--status-warning)] tabular-nums">
            {loading ? <Skeleton className="h-9 w-16" /> : needsReviewCount + openPrCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {needsReviewCount} manual triage · {openPrCount} PRs created
          </div>
        </Link>

        <Link
          href="/reports"
          className="bg-[var(--bg-surface)] border border-[var(--border-default)] hover:border-[var(--border-strong)] rounded-[8px] p-5 transition-colors block"
        >
          <div className="text-sm text-[var(--text-secondary)]">Total runs</div>
          <div className="mt-2 text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
            {loading ? <Skeleton className="h-9 w-16" /> : reports.length}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            View full run history
          </div>
        </Link>
      </section>

      {/* Pending Approvals (only when present) */}
      {!loading && pendingApprovals.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Pending approvals
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Runs requiring a human decision before anything merges or changes.
              </p>
            </div>
            <Link
              href="/reports"
              className="text-sm font-medium text-[var(--action-primary)] hover:underline whitespace-nowrap"
            >
              View all
            </Link>
          </CardHeader>
          <ul className="divide-y divide-[var(--border-default)]">
            {pendingApprovals.slice(0, 4).map((run) => (
              <li
                key={run.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-hover)] transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/reports/${run.id}`}
                      className="font-code text-sm font-medium text-[var(--text-primary)] hover:underline"
                    >
                      {run.id}
                    </Link>
                    <span className="text-sm text-[var(--text-secondary)] truncate">
                      {run.plan_name}
                    </span>
                    <Badge variant="status" status={run.status} size="sm" />
                    {run.drift_report && (
                      <Badge
                        variant="risk"
                        risk={run.drift_report.overall_risk}
                        size="sm"
                      />
                    )}
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] line-clamp-1">
                    {run.proposal?.summary || run.error || "Human approval required."}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {run.pr_result?.pr_url && run.status !== "QUARANTINED" && (
                    <a
                      href={run.pr_result.pr_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--action-primary)] hover:underline px-2 py-1"
                    >
                      <GitPullRequest className="w-4 h-4" aria-hidden="true" />
                      {run.pr_result.action === "SIMULATED_PR"
                        ? "Simulated PR"
                        : run.pr_result.pr_number
                        ? `PR #${run.pr_result.pr_number}`
                        : "Open PR"}
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <ButtonLink href={`/reports/${run.id}`} variant="secondary" size="sm">
                    Review
                  </ButtonLink>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Latest Drift Table (ONLY from latest scan) */}
      <Card>
        <CardHeader>
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Latest drift
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {latestRun
                ? `Showing resources from ${latestRun.plan_name} (${latestRun.id}). Older scans remain in Run history.`
                : "Drifted resources from the most recent scan appear here."}
            </p>
          </div>
          {latestRun && (
            <Badge variant="status" status={latestRun.status} size="sm" />
          )}
        </CardHeader>

        {loading ? (
          <TableSkeleton rows={3} />
        ) : !latestRun ? (
          <EmptyState
            icon={<Play className="w-5 h-5" aria-hidden="true" />}
            title="No drift scans yet"
            description="Run your first scan using a sample Terraform plan, an uploaded plan JSON, or a configured local workspace."
            action={
              <ButtonLink href="/pipeline" variant="primary" size="sm">
                Run scan
              </ButtonLink>
            }
          />
        ) : latestResources.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="w-5 h-5 text-[var(--status-sync)]" aria-hidden="true" />}
            title="Everything is in sync"
            description="The latest scan found no differences between your Terraform code and live cloud state."
          />
        ) : (
          <TableContainer>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border-default)] bg-[var(--bg-page)] text-xs font-medium text-[var(--text-secondary)]">
                  <th className="py-2.5 px-5">Resource</th>
                  <th className="py-2.5 px-4">Change</th>
                  <th className="py-2.5 px-4">Attribute</th>
                  <th className="py-2.5 px-4">Desired (code)</th>
                  <th className="py-2.5 px-4">Live (cloud)</th>
                  <th className="py-2.5 px-5 text-right">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {latestResources.map((res, idx) => {
                  const diff = res.differences[0];
                  const extra = res.differences.length > 1 ? res.differences.length - 1 : 0;
                  return (
                    <tr
                      key={`${res.address}-${idx}`}
                      className="hover:bg-[var(--bg-hover)] transition-colors"
                    >
                      <td className="py-3 px-5 font-code text-xs sm:text-sm text-[var(--text-primary)] font-medium">
                        <Link
                          href={`/reports/${latestRun.id}`}
                          className="hover:underline"
                        >
                          {res.address}
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-[var(--text-secondary)]">
                        {formatActionLabel(res.actions)}
                      </td>
                      <td className="py-3 px-4 font-code text-xs text-[var(--text-primary)]">
                        {diff ? diff.attribute : "Whole resource"}
                        {extra > 0 && (
                          <span className="ml-1.5 text-[var(--text-secondary)]">
                            +{extra} more
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-code text-xs text-[var(--diff-add-text)] max-w-[200px] truncate">
                        {diff ? formatDiffValue(diff.desired) : "—"}
                      </td>
                      <td className="py-3 px-4 font-code text-xs text-[var(--diff-del-text)] max-w-[200px] truncate">
                        {diff ? formatDiffValue(diff.actual) : "—"}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <Badge variant="risk" risk={res.risk} size="sm" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableContainer>
        )}
      </Card>

      {/* Code vs Cloud Preview for Latest Drifted Run */}
      {!loading && latestRun && latestResources.length > 0 && (
        <section className="space-y-3" aria-label="Code vs Cloud comparison">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Code vs Cloud
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Side-by-side comparison from the latest scan with the proposed patch below.
              </p>
            </div>
            <Link
              href={`/reports/${latestRun.id}`}
              className="text-sm font-medium text-[var(--action-primary)] hover:underline"
            >
              Open full run details
            </Link>
          </div>
          <CodeVsCloud
            resources={latestResources.slice(0, 2)}
            patch={latestRun.proposal?.patch}
            filesToModify={latestRun.proposal?.files_to_modify}
          />
        </section>
      )}

      {/* Recent Runs */}
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Recent runs
          </h2>
          <Link
            href="/reports"
            className="text-sm font-medium text-[var(--action-primary)] hover:underline"
          >
            View run history
          </Link>
        </CardHeader>

        {loading ? (
          <TableSkeleton rows={3} />
        ) : reports.length === 0 ? (
          <div className="px-5 py-8 text-sm text-[var(--text-secondary)] text-center">
            No historical runs yet.
          </div>
        ) : (
          <TableContainer>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border-default)] bg-[var(--bg-page)] text-xs font-medium text-[var(--text-secondary)]">
                  <th className="py-2.5 px-5">Run ID</th>
                  <th className="py-2.5 px-4">Plan</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Risk</th>
                  <th className="py-2.5 px-4">AI mode</th>
                  <th className="py-2.5 px-4">Ran</th>
                  <th className="py-2.5 px-5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {reports.slice(0, 5).map((run) => (
                  <tr
                    key={run.id}
                    className="hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <td className="py-3 px-5 font-code text-xs sm:text-sm text-[var(--text-primary)] font-medium">
                      <Link href={`/reports/${run.id}`} className="hover:underline">
                        {run.id}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-code text-xs text-[var(--text-secondary)] max-w-[220px] truncate">
                      {run.plan_name}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="status" status={run.status} size="sm" />
                    </td>
                    <td className="py-3 px-4">
                      {run.drift_report ? (
                        <Badge
                          variant="risk"
                          risk={run.drift_report.overall_risk}
                          size="sm"
                        />
                      ) : (
                        <span className="text-[var(--text-secondary)]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">
                      {run.llm_provider === "mock" ? "Simulated" : run.llm_provider}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                      {formatTimestamp(run.created_at)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <Link
                        href={`/reports/${run.id}`}
                        className="text-sm font-medium text-[var(--action-primary)] hover:underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableContainer>
        )}
      </Card>
    </div>
  );
}
