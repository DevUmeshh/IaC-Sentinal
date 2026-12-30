"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitPullRequest,
  Shield,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { CodeVsCloud } from "@/components/ui/CodeVsCloud";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { fetchReport } from "@/lib/api";
import { formatRunDuration, formatTimestamp } from "@/lib/format";
import type { PipelineRunRecord } from "@/lib/types";

function RunDetailContent() {
  const params = useParams();
  const runId = params.id as string;

  const [record, setRecord] = useState<PipelineRunRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);

  useEffect(() => {
    if (!runId) return;
    let active = true;
    fetchReport(runId)
      .then((data) => {
        if (active) {
          setRecord(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load run.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [runId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="space-y-4 max-w-2xl">
        <Link
          href="/reports"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to run history
        </Link>
        <ErrorState
          title="Run not found"
          message={error || `Could not find run ${runId}.`}
        />
      </div>
    );
  }

  const { drift_report, proposal, validation, pr_result } = record;
  const planCheckStatus =
    validation?.plan_pass === true
      ? "PASS"
      : validation?.plan_pass === false
      ? "FAIL"
      : "NOT_RUN";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-3">
        <Link
          href="/reports"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to run history
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] font-code">
                {record.id}
              </h1>
              <Badge variant="status" status={record.status} size="md" />
              {drift_report && (
                <Badge variant="risk" risk={drift_report.overall_risk} size="md" />
              )}
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              Plan <span className="font-code text-[var(--text-primary)]">{record.plan_name}</span>{" "}
              · Started {formatTimestamp(record.created_at)} · Duration{" "}
              <span className="tabular-nums">{formatRunDuration(record.created_at, record.completed_at)}</span>{" "}
              · Fingerprint{" "}
              <span className="font-code text-[var(--text-primary)]">
                {drift_report?.fingerprint || "none"}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Quarantine or Human Review Alert */}
      {(record.status === "QUARANTINED" || record.status === "NEEDS_HUMAN_REVIEW") && (
        <div className="rounded-[8px] border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-5 py-4 flex items-start gap-3">
          <AlertTriangle
            className="w-5 h-5 text-[var(--status-warning)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1 text-sm">
            <div className="font-semibold text-[var(--text-primary)]">
              {record.status === "QUARANTINED"
                ? "Automated PR blocked — destructive drift requires human review"
                : "Needs human review — AI did not produce an automated patch"}
            </div>
            <p className="text-[var(--text-secondary)]">
              {record.status === "QUARANTINED"
                ? "This plan deletes or replaces infrastructure. Review the Code vs Cloud diff below and update Terraform manually if the change is intentional."
                : record.error || "Inspect the detected drift below and decide on the appropriate Terraform edit."}
            </p>
          </div>
        </div>
      )}

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Code vs Cloud + AI Explanation */}
        <div className="lg:col-span-8 space-y-6">
          {/* Code vs Cloud */}
          <section aria-label="Code vs Cloud" className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Code vs Cloud
            </h2>
            {drift_report && drift_report.resources.length > 0 ? (
              <CodeVsCloud
                resources={drift_report.resources}
                patch={proposal?.patch}
                filesToModify={proposal?.files_to_modify}
              />
            ) : (
              <Card className="px-5 py-6 text-sm text-[var(--text-secondary)]">
                No drifted resources were reported in this run.
              </Card>
            )}
          </section>

          {/* AI Explanation */}
          {proposal && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--action-primary)]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    AI explanation
                  </h2>
                  <Badge variant="neutral" size="sm">
                    AI-generated{record.llm_provider === "mock" ? " · Simulated" : ""}
                  </Badge>
                </div>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  Confidence: {Math.round(proposal.confidence * 100)}%
                </span>
              </CardHeader>
              <div className="p-5 space-y-4 text-sm">
                <div>
                  <div className="text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Summary
                  </div>
                  <p className="text-[var(--text-primary)]">{proposal.summary}</p>
                </div>
                <div>
                  <div className="text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Likely cause
                  </div>
                  <p className="text-[var(--text-secondary)]">{proposal.root_cause_hypothesis}</p>
                </div>
                <div>
                  <div className="text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Recommended action
                  </div>
                  <p className="text-[var(--text-primary)] font-medium">
                    {proposal.recommended_action}
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* Collapsed Logs */}
          <Card>
            <button
              type="button"
              onClick={() => setLogsOpen((v) => !v)}
              aria-expanded={logsOpen}
              className="w-full px-5 py-3.5 flex items-center justify-between text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span>Run logs ({record.logs.length})</span>
              {logsOpen ? (
                <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
              )}
            </button>
            {logsOpen && (
              <div className="border-t border-[var(--border-default)] p-4 bg-[var(--bg-page)]">
                {record.logs.length > 0 ? (
                  <pre className="font-code text-xs text-[var(--text-secondary)] overflow-x-auto max-h-72 leading-relaxed m-0">
                    {record.logs.join("\n")}
                  </pre>
                ) : (
                  <p className="text-sm text-[var(--text-secondary)]">No logs recorded.</p>
                )}
              </div>
            )}
          </Card>
        </div>

        {/* Right: Validation Checks + Pull Request */}
        <div className="lg:col-span-4 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Validation checks
                </h2>
              </div>
            </CardHeader>

            {validation ? (
              <div className="p-5 space-y-3 text-sm">
                <div className="flex items-center justify-between py-2 border-b border-[var(--border-default)]">
                  <span className="text-[var(--text-secondary)]">Mode</span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {validation.validation_mode === "terraform_cli"
                      ? "Terraform CLI"
                      : "Static fallback"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="font-code text-xs text-[var(--text-primary)]">terraform fmt</span>
                  <Badge
                    variant="status"
                    status={validation.format_pass ? "PASS" : "FAIL"}
                    size="sm"
                  >
                    {validation.format_pass ? "Pass" : "Fail"}
                  </Badge>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="font-code text-xs text-[var(--text-primary)]">terraform validate</span>
                  <Badge
                    variant="status"
                    status={validation.validate_pass ? "PASS" : "FAIL"}
                    size="sm"
                  >
                    {validation.validate_pass ? "Pass" : "Fail"}
                  </Badge>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="font-code text-xs text-[var(--text-primary)]">terraform plan</span>
                  <Badge variant="status" status={planCheckStatus} size="sm">
                    {planCheckStatus === "PASS"
                      ? "Pass"
                      : planCheckStatus === "FAIL"
                      ? "Fail"
                      : "Not run"}
                  </Badge>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-[var(--text-primary)]">Unexpected destroy</span>
                  <Badge
                    variant="status"
                    status={validation.unexpected_destroy ? "FAIL" : "PASS"}
                    size="sm"
                  >
                    {validation.unexpected_destroy ? "Blocked" : "Safe"}
                  </Badge>
                </div>

                {validation.fallback_reason && (
                  <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-page)] border border-[var(--border-default)] rounded-[6px] p-3 mt-2">
                    {validation.fallback_reason}
                  </p>
                )}

                {validation.errors.length > 0 && (
                  <div className="text-xs text-[var(--status-critical)] bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] rounded-[6px] p-3 space-y-1">
                    {validation.errors.map((err, i) => (
                      <div key={i}>{err}</div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-5 text-sm text-[var(--text-secondary)]">
                Validation did not run for this scan.
              </div>
            )}
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <GitPullRequest className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Pull request
                </h2>
              </div>
              {pr_result?.action === "SIMULATED_PR" && (
                <Badge variant="neutral" size="sm">
                  Simulated
                </Badge>
              )}
            </CardHeader>

            {pr_result ? (
              <div className="p-5 space-y-3 text-sm">
                <div>
                  <div className="text-xs text-[var(--text-secondary)]">Action</div>
                  <div className="font-medium text-[var(--text-primary)]">
                    {pr_result.action === "SIMULATED_PR"
                      ? "Simulated PR (dry run)"
                      : pr_result.action === "CREATED_PR"
                      ? "Pull request created"
                      : pr_result.action === "SUPPRESSED_DUPLICATE"
                      ? "Duplicate PR suppressed"
                      : pr_result.action}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-[var(--text-secondary)]">Branch</div>
                  <div className="font-code text-xs text-[var(--text-primary)] break-all">
                    {pr_result.branch}
                  </div>
                </div>

                {pr_result.pr_url && (
                  <div>
                    <div className="text-xs text-[var(--text-secondary)]">Link</div>
                    {pr_result.action === "SIMULATED_PR" ? (
                      <span className="font-code text-xs text-[var(--text-secondary)] break-all">
                        {pr_result.pr_url} (not created on GitHub)
                      </span>
                    ) : (
                      <a
                        href={pr_result.pr_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--action-primary)] hover:underline break-all"
                      >
                        <span>{pr_result.pr_url}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}

                <div>
                  <div className="text-xs text-[var(--text-secondary)] mb-1">
                    PR body preview
                  </div>
                  <pre className="p-3 rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-default)] font-code text-xs text-[var(--text-secondary)] overflow-x-auto max-h-56 whitespace-pre-wrap">
                    {pr_result.body}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="p-5 text-sm text-[var(--text-secondary)]">
                No Pull Request was created for this run.
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function RunDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <RunDetailContent />
    </Suspense>
  );
}
