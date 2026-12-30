"use client";

import React, { useState } from "react";
import type { PipelineRunRecord } from "@/lib/types";
import {
  formatActionLabel,
  formatDiffValuePretty,
  formatRunDuration,
  formatTimestamp,
  getRunStatusKey,
} from "@/lib/format";
import { Button, ButtonLink } from "./Button";
import { RiskLabel } from "./RiskLabel";
import { StatusText } from "./StatusText";

interface DiffViewerProps {
  run: PipelineRunRecord;
  showDetailLink?: boolean;
  onDelete?: (run: PipelineRunRecord) => void;
}

export function DiffViewer({
  run,
  showDetailLink = false,
  onDelete,
}: DiffViewerProps) {
  const [copied, setCopied] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);

  const statusKey = getRunStatusKey(run);
  const { drift_report, proposal, validation, pr_result } = run;
  const resources = drift_report?.resources || [];

  const handleCopy = () => {
    if (!proposal?.patch) return;
    navigator.clipboard?.writeText(proposal.patch);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const planCheckStatus =
    validation?.plan_pass === true
      ? "pass"
      : validation?.plan_pass === false
      ? "failed"
      : "not_run";

  return (
    <div className="divide-y divide-[var(--color-border)]">
      {/* Header summary strip */}
      <div className="px-[var(--space-4)] py-[var(--space-3)] flex flex-wrap items-start justify-between gap-[var(--space-3)] bg-[var(--color-surface)]">
        <div className="space-y-[var(--space-1)] min-w-0">
          <div className="flex flex-wrap items-center gap-[var(--space-3)]">
            <span className="font-code text-[length:var(--text-base)] font-semibold text-[var(--color-text)]">
              {run.id}
            </span>
            <StatusText status={statusKey} />
            {drift_report && <RiskLabel risk={drift_report.overall_risk} />}
            {run.llm_provider === "mock" && (
              <span className="text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
                Simulated AI
              </span>
            )}
          </div>
          <p className="text-[length:var(--text-xs)] text-[var(--color-text-muted)] tabular-nums">
            <span className="font-code text-[var(--color-text)]">{run.plan_name}</span>
            {" · "}
            {formatTimestamp(run.created_at)}
            {" · "}
            {formatRunDuration(run.created_at, run.completed_at)}
            {drift_report?.fingerprint && (
              <>
                {" · "}
                <span className="font-code">{drift_report.fingerprint}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-[var(--space-2)] shrink-0">
          {showDetailLink && (
            <ButtonLink href={`/reports/${run.id}`} variant="secondary" size="sm">
              Open run detail
            </ButtonLink>
          )}
          {pr_result?.pr_url &&
            pr_result.action !== "SIMULATED_PR" &&
            statusKey !== "blocked" && (
              <a
                href={pr_result.pr_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-[var(--space-2)] py-[var(--space-1)] min-h-[28px] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[length:var(--text-xs)] font-medium text-[var(--color-accent)] hover:bg-[var(--color-hover)] whitespace-nowrap"
              >
                {pr_result.pr_number ? `Open PR #${pr_result.pr_number}` : "Open PR"}
              </a>
            )}
          {onDelete && (
            <Button variant="danger" size="sm" onClick={() => onDelete(run)}>
              Delete
            </Button>
          )}
        </div>
      </div>

      {/* Blocking / review notice */}
      {(statusKey === "blocked" || statusKey === "needs_review" || statusKey === "failed") && (
        <div
          className={`px-[var(--space-4)] py-[var(--space-3)] text-[length:var(--text-sm)] ${
            statusKey === "needs_review"
              ? "bg-[var(--color-warn-bg)] text-[var(--color-text)]"
              : "bg-[var(--color-danger-bg)] text-[var(--color-text)]"
          }`}
        >
          <span
            className={`font-semibold mr-[var(--space-2)] ${
              statusKey === "needs_review"
                ? "text-[var(--color-warn)]"
                : "text-[var(--color-danger)]"
            }`}
          >
            {statusKey === "blocked"
              ? "Blocked:"
              : statusKey === "needs_review"
              ? "Needs review:"
              : "Failed:"}
          </span>
          {statusKey === "blocked"
            ? "Destructive change detected (delete or replace). Automated PR creation was stopped for human review."
            : run.error || "Manual inspection is required before changing Terraform code."}
        </div>
      )}

      {/* Code vs Cloud diff */}
      <div className="px-[var(--space-4)] py-[var(--space-4)] space-y-[var(--space-3)]">
        <div className="flex items-center justify-between gap-[var(--space-2)]">
          <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--color-text)]">
            Code vs Cloud
          </h2>
          <span className="text-[length:var(--text-xs)] text-[var(--color-text-muted)] tabular-nums">
            {resources.length} {resources.length === 1 ? "resource" : "resources"}
          </span>
        </div>

        {resources.length === 0 ? (
          <p className="text-[length:var(--text-sm)] text-[var(--color-text-muted)]">
            No differences reported between Terraform code and live state.
          </p>
        ) : (
          <div className="space-y-[var(--space-3)]">
            {resources.map((res, rIdx) => (
              <div
                key={`${res.address}-${rIdx}`}
                className="border border-[var(--color-border)] rounded-[var(--radius)] overflow-hidden"
              >
                <div className="px-[var(--space-3)] py-[var(--space-2)] bg-[var(--color-subtle)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-[var(--space-2)]">
                  <div className="flex flex-wrap items-center gap-[var(--space-2)] min-w-0">
                    <span className="font-code text-[length:var(--text-xs)] font-semibold text-[var(--color-text)] break-all">
                      {res.address}
                    </span>
                    <span className="text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
                      {formatActionLabel(res.actions)}
                    </span>
                  </div>
                  <RiskLabel risk={res.risk} />
                </div>

                {res.differences.length > 0 ? (
                  <div className="divide-y divide-[var(--color-border)]">
                    <div className="hidden sm:grid sm:grid-cols-12 text-[length:var(--text-xs)] font-medium text-[var(--color-text-muted)] bg-[var(--color-bg)]">
                      <div className="col-span-3 px-[var(--space-3)] py-[var(--space-1)]">
                        Attribute
                      </div>
                      <div className="col-span-4 px-[var(--space-3)] py-[var(--space-1)] border-l border-[var(--color-border)]">
                        Desired (code)
                      </div>
                      <div className="col-span-5 px-[var(--space-3)] py-[var(--space-1)] border-l border-[var(--color-border)]">
                        Live (cloud)
                      </div>
                    </div>

                    {res.differences.map((diff, dIdx) => (
                      <div
                        key={`${diff.attribute}-${dIdx}`}
                        className="grid grid-cols-1 sm:grid-cols-12 text-[length:var(--text-xs)]"
                      >
                        <div className="sm:col-span-3 px-[var(--space-3)] py-[var(--space-2)] font-code font-medium text-[var(--color-text)] break-all bg-[var(--color-surface)]">
                          {diff.attribute}
                        </div>
                        <div className="sm:col-span-4 px-[var(--space-3)] py-[var(--space-2)] sm:border-l border-[var(--color-border)] bg-[var(--color-diff-add-bg)]">
                          <div className="sm:hidden text-[var(--color-text-muted)] mb-[var(--space-1)]">
                            Desired (code)
                          </div>
                          <pre className="m-0 font-code text-[var(--color-diff-add-text)] whitespace-pre-wrap break-all leading-[var(--leading-code)]">
                            {formatDiffValuePretty(diff.desired)}
                          </pre>
                        </div>
                        <div className="sm:col-span-5 px-[var(--space-3)] py-[var(--space-2)] sm:border-l border-[var(--color-border)] bg-[var(--color-diff-del-bg)]">
                          <div className="sm:hidden text-[var(--color-text-muted)] mb-[var(--space-1)]">
                            Live (cloud)
                          </div>
                          <pre className="m-0 font-code text-[var(--color-diff-del-text)] whitespace-pre-wrap break-all leading-[var(--leading-code)]">
                            {formatDiffValuePretty(diff.actual)}
                          </pre>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-[var(--space-3)] py-[var(--space-2)] text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
                    Whole-resource {formatActionLabel(res.actions).toLowerCase()}.
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Proposed patch */}
      <div className="px-[var(--space-4)] py-[var(--space-4)] space-y-[var(--space-2)]">
        <div className="flex flex-wrap items-center justify-between gap-[var(--space-2)]">
          <div className="flex flex-wrap items-center gap-[var(--space-2)]">
            <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--color-text)]">
              Proposed patch
            </h2>
            {proposal?.files_to_modify && proposal.files_to_modify.length > 0 && (
              <span className="font-code text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
                {proposal.files_to_modify.join(", ")}
              </span>
            )}
          </div>
          {proposal?.patch && (
            <Button variant="secondary" size="sm" onClick={handleCopy}>
              {copied ? "Copied" : "Copy patch"}
            </Button>
          )}
        </div>

        {proposal?.patch ? (
          <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-bg)] py-[var(--space-1)] overflow-x-auto">
            {proposal.patch.split("\n").map((line, idx) => {
              let rowStyle = "text-[var(--color-text-muted)]";
              if (line.startsWith("+") && !line.startsWith("+++")) {
                rowStyle = "bg-[var(--color-diff-add-bg)] text-[var(--color-diff-add-text)]";
              } else if (line.startsWith("-") && !line.startsWith("---")) {
                rowStyle = "bg-[var(--color-diff-del-bg)] text-[var(--color-diff-del-text)]";
              } else if (line.startsWith("@@")) {
                rowStyle = "text-[var(--color-diff-hunk)] font-medium";
              }
              return (
                <div
                  key={idx}
                  className={`flex gap-[var(--space-3)] px-[var(--space-3)] py-[1px] font-code text-[length:var(--text-xs)] leading-[var(--leading-code)] ${rowStyle}`}
                >
                  <span className="w-[24px] text-right select-none text-[var(--color-text-muted)] tabular-nums shrink-0">
                    {idx + 1}
                  </span>
                  <pre className="m-0 font-code whitespace-pre-wrap break-all flex-1 min-w-0">
                    {line || " "}
                  </pre>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-[length:var(--text-sm)] text-[var(--color-text-muted)]">
            No automated patch produced for this run.
          </p>
        )}
      </div>

      {/* Validation checks + AI explanation side by side on wide panes */}
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--color-border)]">
        {/* Validation */}
        <div className="px-[var(--space-4)] py-[var(--space-4)] space-y-[var(--space-2)]">
          <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--color-text)]">
            Validation
          </h2>

          {validation ? (
            <dl className="divide-y divide-[var(--color-border)] text-[length:var(--text-xs)]">
              <div className="flex items-center justify-between py-[var(--space-1)]">
                <dt className="text-[var(--color-text-muted)]">Mode</dt>
                <dd className="font-medium text-[var(--color-text)]">
                  {validation.validation_mode === "terraform_cli"
                    ? "Terraform CLI"
                    : "Static fallback"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-[var(--space-1)]">
                <dt className="font-code text-[var(--color-text)]">terraform fmt</dt>
                <dd>
                  <StatusText status={validation.format_pass ? "pass" : "failed"} />
                </dd>
              </div>
              <div className="flex items-center justify-between py-[var(--space-1)]">
                <dt className="font-code text-[var(--color-text)]">terraform validate</dt>
                <dd>
                  <StatusText status={validation.validate_pass ? "pass" : "failed"} />
                </dd>
              </div>
              <div className="flex items-center justify-between py-[var(--space-1)]">
                <dt className="font-code text-[var(--color-text)]">terraform plan</dt>
                <dd>
                  <StatusText status={planCheckStatus} />
                </dd>
              </div>
              <div className="flex items-center justify-between py-[var(--space-1)]">
                <dt className="text-[var(--color-text)]">Unexpected destroy</dt>
                <dd>
                  <StatusText
                    status={validation.unexpected_destroy ? "blocked" : "pass"}
                    label={validation.unexpected_destroy ? "Blocked" : "None"}
                  />
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
              Validation did not run.
            </p>
          )}

          {validation?.fallback_reason && (
            <p className="text-[length:var(--text-xs)] text-[var(--color-text-muted)] pt-[var(--space-1)]">
              {validation.fallback_reason}
            </p>
          )}
          {validation && validation.errors.length > 0 && (
            <ul className="text-[length:var(--text-xs)] text-[var(--color-danger)] space-y-[var(--space-1)] pt-[var(--space-1)]">
              {validation.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>

        {/* AI explanation */}
        <div className="px-[var(--space-4)] py-[var(--space-4)] space-y-[var(--space-2)]">
          <div className="flex flex-wrap items-center justify-between gap-[var(--space-2)]">
            <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--color-text)]">
              AI explanation
            </h2>
            <span className="text-[length:var(--text-xs)] text-[var(--color-text-muted)] tabular-nums">
              {run.llm_provider === "mock" ? "AI-generated · Simulated" : "AI-generated"}
              {proposal ? ` · ${Math.round(proposal.confidence * 100)}%` : ""}
            </span>
          </div>

          {proposal ? (
            <div className="space-y-[var(--space-2)] text-[length:var(--text-xs)]">
              <p className="text-[var(--color-text)] leading-[var(--leading-base)]">
                {proposal.summary}
              </p>
              <p className="text-[var(--color-text-muted)] leading-[var(--leading-base)]">
                <span className="font-medium text-[var(--color-text)]">Cause: </span>
                {proposal.root_cause_hypothesis}
              </p>
              <p className="text-[var(--color-text)] leading-[var(--leading-base)]">
                <span className="font-medium">Next action: </span>
                {proposal.recommended_action}
              </p>
            </div>
          ) : (
            <p className="text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
              No AI explanation recorded for this run.
            </p>
          )}

          {pr_result && (
            <div className="pt-[var(--space-2)] border-t border-[var(--color-border)] text-[length:var(--text-xs)] space-y-[var(--space-1)]">
              <div className="flex items-center justify-between gap-[var(--space-2)]">
                <span className="text-[var(--color-text-muted)]">Pull request</span>
                <span className="font-medium text-[var(--color-text)]">
                  {pr_result.action === "SIMULATED_PR"
                    ? "Simulated (dry run)"
                    : pr_result.action === "CREATED_PR"
                    ? "PR created"
                    : pr_result.action === "SUPPRESSED_DUPLICATE"
                    ? "Duplicate suppressed"
                    : pr_result.action}
                </span>
              </div>
              <div className="font-code text-[var(--color-text-muted)] break-all">
                {pr_result.branch}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Expandable logs */}
      <div className="px-[var(--space-4)] py-[var(--space-3)]">
        <button
          type="button"
          onClick={() => setLogsOpen((v) => !v)}
          aria-expanded={logsOpen}
          className="text-[length:var(--text-xs)] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
        >
          {logsOpen ? "Hide logs" : "Show logs"} ({run.logs.length})
        </button>
        {logsOpen && (
          <pre className="mt-[var(--space-2)] p-[var(--space-3)] border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-bg)] font-code text-[length:var(--text-xs)] text-[var(--color-text-muted)] overflow-x-auto max-h-[240px] leading-[var(--leading-code)]">
            {run.logs.length > 0 ? run.logs.join("\n") : "No logs recorded."}
          </pre>
        )}
      </div>
    </div>
  );
}
