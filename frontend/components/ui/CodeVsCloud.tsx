"use client";

import React, { useState } from "react";
import { Check, Copy, FileCode2 } from "lucide-react";
import type { ResourceDrift } from "@/lib/types";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { formatActionLabel, formatDiffValuePretty } from "@/lib/format";

interface CodeVsCloudProps {
  resources: ResourceDrift[];
  patch?: string;
  filesToModify?: string[];
}

export function CodeVsCloud({
  resources,
  patch,
  filesToModify,
}: CodeVsCloudProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!patch) return;
    navigator.clipboard?.writeText(patch);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4">
      {resources.map((res, rIdx) => (
        <div
          key={`${res.address}-${rIdx}`}
          className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] overflow-hidden"
        >
          {/* Resource header */}
          <div className="px-5 py-3.5 border-b border-[var(--border-default)] bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span className="font-code text-sm font-medium text-[var(--text-primary)] break-all">
                {res.address}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                {formatActionLabel(res.actions)}
              </span>
            </div>
            <Badge variant="risk" risk={res.risk} size="sm" />
          </div>

          {/* Side-by-side column headings */}
          {res.differences.length > 0 ? (
            <div className="divide-y divide-[var(--border-default)]">
              <div className="hidden sm:grid sm:grid-cols-12 text-xs font-medium text-[var(--text-secondary)] bg-[var(--bg-page)] border-b border-[var(--border-default)]">
                <div className="col-span-3 px-5 py-2">Attribute</div>
                <div className="col-span-4 px-5 py-2 border-l border-[var(--border-default)]">
                  Desired (Terraform code)
                </div>
                <div className="col-span-5 px-5 py-2 border-l border-[var(--border-default)]">
                  Live (AWS cloud)
                </div>
              </div>

              {res.differences.map((diff, dIdx) => (
                <div
                  key={`${diff.attribute}-${dIdx}`}
                  className="grid grid-cols-1 sm:grid-cols-12 text-sm"
                >
                  <div className="sm:col-span-3 px-5 py-3 font-code text-xs sm:text-sm font-medium text-[var(--text-primary)] break-all flex items-start">
                    <span className="px-1.5 py-0.5 rounded-[4px] bg-[var(--status-warning-bg)] text-[var(--status-warning)] border border-[var(--status-warning-border)]">
                      {diff.attribute}
                    </span>
                  </div>

                  <div className="sm:col-span-4 px-5 py-3 sm:border-l border-[var(--border-default)] bg-[var(--diff-add-bg)]">
                    <div className="text-xs font-medium text-[var(--text-secondary)] sm:hidden mb-1">
                      Desired (Terraform code)
                    </div>
                    <pre className="font-code text-xs sm:text-[13px] text-[var(--diff-add-text)] whitespace-pre-wrap break-all m-0">
                      {formatDiffValuePretty(diff.desired)}
                    </pre>
                  </div>

                  <div className="sm:col-span-5 px-5 py-3 sm:border-l border-[var(--border-default)] bg-[var(--diff-del-bg)]">
                    <div className="text-xs font-medium text-[var(--text-secondary)] sm:hidden mb-1">
                      Live (AWS cloud)
                    </div>
                    <pre className="font-code text-xs sm:text-[13px] text-[var(--diff-del-text)] whitespace-pre-wrap break-all m-0">
                      {formatDiffValuePretty(diff.actual)}
                    </pre>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-4 text-sm text-[var(--text-secondary)]">
              Whole-resource change ({formatActionLabel(res.actions).toLowerCase()}). No individual attribute diff reported.
            </div>
          )}
        </div>
      ))}

      {/* Proposed patch directly below */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[8px] overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border-default)] bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
            <FileCode2 className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <span>Proposed patch</span>
            {filesToModify && filesToModify.length > 0 && (
              <span className="font-code text-xs text-[var(--text-secondary)]">
                ({filesToModify.join(", ")})
              </span>
            )}
          </div>
          {patch && (
            <Button variant="secondary" size="sm" onClick={handleCopy}>
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--status-sync)]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy patch
                </>
              )}
            </Button>
          )}
        </div>

        {patch ? (
          <div className="overflow-x-auto bg-[var(--bg-page)] py-2">
            {patch.split("\n").map((line, idx) => {
              let rowStyle = "text-[var(--text-secondary)]";
              if (line.startsWith("+") && !line.startsWith("+++")) {
                rowStyle = "bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]";
              } else if (line.startsWith("-") && !line.startsWith("---")) {
                rowStyle = "bg-[var(--diff-del-bg)] text-[var(--diff-del-text)]";
              } else if (line.startsWith("@@")) {
                rowStyle = "text-[var(--diff-hunk-text)] font-medium";
              }
              return (
                <div
                  key={idx}
                  className={`flex gap-4 px-4 py-0.5 text-[13px] font-code leading-relaxed ${rowStyle}`}
                >
                  <span className="w-7 text-right select-none text-[var(--text-muted)] tabular-nums shrink-0">
                    {idx + 1}
                  </span>
                  <pre className="m-0 whitespace-pre-wrap break-all font-code flex-1 min-w-0">{line || " "}</pre>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-5 py-6 text-sm text-[var(--text-secondary)]">
            No automated patch was generated for this run.
          </div>
        )}
      </div>
    </div>
  );
}
