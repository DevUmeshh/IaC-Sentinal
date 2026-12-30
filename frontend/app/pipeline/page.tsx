"use client";

import React, { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { RiskLabel } from "@/components/ui/RiskLabel";
import { StatusText } from "@/components/ui/StatusText";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  fetchConfig,
  fetchFixtures,
  fetchHealth,
  fetchReport,
  getApiBaseUrl,
  triggerPipelineRun,
  triggerTargetScan,
  uploadPlanFile,
} from "@/lib/api";
import { formatDurationMs, getRunStatusKey } from "@/lib/format";
import type {
  FixtureInfo,
  JsonValue,
  PipelineRunRecord,
  StageUpdatePayload,
} from "@/lib/types";

type SourceMode = "sample" | "upload" | "live";

const STAGES: Array<{ id: number; title: string }> = [
  { id: 1, title: "Plan ingestion" },
  { id: 2, title: "Risk scoring" },
  { id: 3, title: "AI reasoning" },
  { id: 4, title: "Sandbox staging" },
  { id: 5, title: "Validation checks" },
  { id: 6, title: "GitHub pull request" },
];

const INITIAL_STATUS: Record<number, string> = {
  1: "pending",
  2: "pending",
  3: "pending",
  4: "pending",
  5: "pending",
  6: "pending",
};

const TERMINAL_STATUSES = [
  "SUCCESS",
  "FAILED",
  "NO_DRIFT",
  "QUARANTINED",
  "BLOCKED",
  "NEEDS_HUMAN_REVIEW",
];

function inferFixtureRisk(filename: string, description: string) {
  const text = `${filename} ${description}`.toLowerCase();
  if (text.includes("critical") || text.includes("delete") || text.includes("replace")) return "CRITICAL";
  if (text.includes("high") || text.includes("multiple")) return "HIGH";
  if (text.includes("medium")) return "MEDIUM";
  return "LOW";
}

export default function RunScanPage() {
  const [sourceMode, setSourceMode] = useState<SourceMode>("sample");
  const [fixtures, setFixtures] = useState<FixtureInfo[]>([]);
  const [selectedFixture, setSelectedFixture] = useState("update_plan.json");

  const [uploadedPlan, setUploadedPlan] = useState<Record<string, JsonValue> | null>(null);
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [targetRepo, setTargetRepo] = useState("");
  const [targetBranch, setTargetBranch] = useState("main");
  const [terraformDir, setTerraformDir] = useState("");

  const [llmProvider, setLlmProvider] = useState("mock");
  const [dryRun, setDryRun] = useState(true);

  const [apiOffline, setApiOffline] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const [started, setStarted] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [stageStatuses, setStageStatuses] = useState<Record<number, string>>(INITIAL_STATUS);
  const [stageMessages, setStageMessages] = useState<Record<number, string>>({});
  const [stageLogs, setStageLogs] = useState<Record<number, string[]>>({});
  const [stageDurations, setStageDurations] = useState<Record<number, number>>({});
  const [expandedLogs, setExpandedLogs] = useState<Record<number, boolean>>({});
  const [finalRecord, setFinalRecord] = useState<PipelineRunRecord | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stageStartRef = useRef<Record<number, number>>({});

  const stopConnections = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    Promise.allSettled([fetchHealth(), fetchFixtures(), fetchConfig()]).then(
      ([healthRes, fixRes, cfgRes]) => {
        if (!active) return;
        setApiOffline(healthRes.status === "rejected");
        if (fixRes.status === "fulfilled") {
          setFixtures(fixRes.value);
          if (fixRes.value.length > 0 && !fixRes.value.some((f) => f.filename === "update_plan.json")) {
            setSelectedFixture(fixRes.value[0].filename);
          }
        }
        if (cfgRes.status === "fulfilled") {
          setTargetRepo(cfgRes.value.github_repository || "");
          setTargetBranch(cfgRes.value.github_base_branch || "main");
          setTerraformDir(cfgRes.value.default_terraform_dir || "");
          if (cfgRes.value.llm_provider) setLlmProvider(cfgRes.value.llm_provider);
        }
      }
    );
    return () => {
      active = false;
      stopConnections();
    };
  }, []);

  const reset = () => {
    stopConnections();
    setStarted(false);
    setIsRunning(false);
    setLaunchError(null);
    setStageStatuses(INITIAL_STATUS);
    setStageMessages({});
    setStageLogs({});
    setStageDurations({});
    setExpandedLogs({});
    stageStartRef.current = {};
    setFinalRecord(null);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const data = await uploadPlanFile(file);
      setUploadedPlan(data.plan_content);
      setUploadedName(file.name);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to upload plan JSON.");
    }
  };

  const syncFromRecord = (full: PipelineRunRecord) => {
    setFinalRecord(full);
    if (!TERMINAL_STATUSES.includes(full.status)) return;
    setIsRunning(false);
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }

    setStageStatuses((prev) => {
      const next = { ...prev };
      if (full.status === "NO_DRIFT") {
        next[1] = "completed";
        next[2] = "completed";
        next[3] = "skipped";
        next[4] = "skipped";
        next[5] = "skipped";
        next[6] = "skipped";
      } else if (full.status === "QUARANTINED" || full.status === "BLOCKED") {
        next[1] = "completed";
        next[2] = "completed";
        next[3] = "completed";
        next[4] = "completed";
        next[5] = "blocked";
        next[6] = "skipped";
      } else if (full.status === "NEEDS_HUMAN_REVIEW") {
        next[1] = "completed";
        next[2] = "completed";
        next[3] = "needs_review";
        next[4] = "skipped";
        next[5] = "skipped";
        next[6] = "skipped";
      } else if (full.status === "FAILED") {
        const runningEntry = Object.entries(next).find(([, st]) => st === "running");
        const failStage = runningEntry ? Number(runningEntry[0]) : 6;
        next[failStage] = "failed";
        if (full.error) {
          setStageMessages((m) => ({ ...m, [failStage]: full.error || "Failed" }));
        }
      } else if (full.status === "SUCCESS") {
        next[1] = "completed";
        next[2] = "completed";
        next[3] = "completed";
        next[4] = "completed";
        next[5] = "completed";
        next[6] = "completed";
      }
      return next;
    });

    if (full.logs && full.logs.length > 0) {
      setStageLogs((prev) => {
        const next = { ...prev };
        for (const line of full.logs) {
          const match = line.match(/Stage (\d+):/);
          const stageNum = match ? Number(match[1]) : 1;
          if (!next[stageNum]) next[stageNum] = [];
          if (!next[stageNum].includes(line)) next[stageNum] = [...next[stageNum], line];
        }
        return next;
      });
    }
  };

  const startPolling = (runId: string) => {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      try {
        syncFromRecord(await fetchReport(runId));
      } catch {
        // Keep polling until terminal
      }
    }, 1200);
  };

  const handleRun = async () => {
    reset();
    setStarted(true);
    setIsRunning(true);
    setApiOffline(false);

    const startTs = Date.now();
    stageStartRef.current = { 1: startTs };
    setStageStatuses({ ...INITIAL_STATUS, 1: "running" });

    try {
      const record =
        sourceMode === "live"
          ? await triggerTargetScan({
              target_repo: targetRepo.trim() || undefined,
              target_branch: targetBranch.trim() || undefined,
              terraform_dir: terraformDir.trim() || undefined,
              llm_provider: llmProvider,
              dry_run: dryRun,
            })
          : await triggerPipelineRun({
              fixture_name: sourceMode === "sample" ? selectedFixture : undefined,
              plan_content: sourceMode === "upload" ? uploadedPlan : undefined,
              llm_provider: llmProvider,
              dry_run: dryRun,
              target_repo: targetRepo.trim() || undefined,
              target_branch: targetBranch.trim() || undefined,
            });

      setFinalRecord(record);
      if (TERMINAL_STATUSES.includes(record.status)) {
        syncFromRecord(record);
        return;
      }

      startPolling(record.id);

      const apiBase = getApiBaseUrl();
      const wsUrl = apiBase
        ? `${apiBase.startsWith("https") ? "wss:" : "ws:"}//${apiBase.replace(/^https?:\/\//, "")}/ws/pipeline/${record.id}`
        : `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws/pipeline/${record.id}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as StageUpdatePayload;
          const n = payload.stage;
          const ts = Date.parse(payload.timestamp) || Date.now();

          if (n > 0) {
            if (payload.status === "running" && !stageStartRef.current[n]) {
              stageStartRef.current[n] = ts;
            } else if (["completed", "failed", "quarantined", "blocked"].includes(payload.status)) {
              const s = stageStartRef.current[n] || ts;
              setStageDurations((p) => ({ ...p, [n]: Math.max(0, ts - s) }));
            }

            setStageStatuses((prev) => {
              const next = { ...prev, [n]: payload.status };
              for (let i = 1; i < n; i++) {
                if (next[i] === "running" || next[i] === "pending") next[i] = "completed";
              }
              return next;
            });
            setStageMessages((prev) => ({ ...prev, [n]: payload.message }));
            setStageLogs((prev) => ({
              ...prev,
              [n]: [...(prev[n] || []), `[${payload.status}] ${payload.message}`],
            }));
          } else if (payload.status === "failed") {
            setStageStatuses((prev) => ({ ...prev, 1: "failed" }));
            setStageMessages((prev) => ({ ...prev, 1: payload.message }));
          }

          const terminal =
            (n === 6 && ["completed", "failed", "quarantined", "blocked", "skipped"].includes(payload.status)) ||
            ["quarantined", "blocked", "failed"].includes(payload.status) ||
            (n === 2 && payload.message.toLowerCase().includes("no drift"));

          if (terminal) {
            fetchReport(record.id)
              .then(syncFromRecord)
              .catch(() => setIsRunning(false));
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => startPolling(record.id);
      ws.onclose = () => startPolling(record.id);
    } catch (err) {
      setIsRunning(false);
      setStageStatuses({ ...INITIAL_STATUS, 1: "failed" });
      setLaunchError(err instanceof Error ? err.message : "Could not start scan.");
    }
  };

  const canRun =
    !isRunning &&
    (sourceMode === "sample"
      ? Boolean(selectedFixture)
      : sourceMode === "upload"
      ? Boolean(uploadedPlan)
      : Boolean(terraformDir.trim()));

  const inputClass =
    "w-full px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[length:var(--text-sm)] text-[var(--color-text)]";

  const finalKey = finalRecord && TERMINAL_STATUSES.includes(finalRecord.status)
    ? getRunStatusKey(finalRecord)
    : null;

  return (
    <div className="flex-1 flex flex-col">
      <PageHeader
        title="Run scan"
        description="Choose a plan source, set options, and start a 6-stage drift check."
        action={
          started ? (
            <Button variant="secondary" size="md" onClick={reset} disabled={isRunning}>
              New scan
            </Button>
          ) : undefined
        }
      />

      <div className="app-container py-[var(--space-6)]">
        <div className="max-w-[720px] space-y-[var(--space-6)]">
          {apiOffline && (
            <ErrorState
              offline
              message="Could not reach the backend API to load fixtures and settings."
              onRetry={() => window.location.reload()}
            />
          )}

          {launchError && <ErrorState title="Scan could not start" message={launchError} />}

          {/* Configuration column */}
          {!started && (
            <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] px-[var(--space-4)] divide-y divide-[var(--color-border)]">
              <FormField label="Source" hint="Sample plans are simulated JSON files.">
                <div className="space-y-[var(--space-3)]">
                  <div
                    role="tablist"
                    aria-label="Plan source"
                    className="inline-flex border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-subtle)] p-[var(--space-1)] gap-[var(--space-1)]"
                  >
                    {[
                      { id: "sample" as const, label: "Sample" },
                      { id: "upload" as const, label: "Upload" },
                      { id: "live" as const, label: "Live AWS" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={sourceMode === tab.id}
                        onClick={() => {
                          setSourceMode(tab.id);
                          setLaunchError(null);
                        }}
                        className={`px-[var(--space-3)] py-[var(--space-1)] rounded-[var(--radius)] text-[length:var(--text-xs)] font-medium cursor-pointer ${
                          sourceMode === tab.id
                            ? "bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)]"
                            : "text-[var(--color-text-muted)] border border-transparent hover:text-[var(--color-text)]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {sourceMode === "sample" && (
                    <div className="border border-[var(--color-border)] rounded-[var(--radius)] divide-y divide-[var(--color-border)]">
                      {(fixtures.length > 0
                        ? fixtures
                        : [
                            {
                              filename: "update_plan.json",
                              description: "S3 bucket Environment tag update (Low Risk)",
                              resource_count: 1,
                              terraform_version: "1.7.0",
                            },
                          ]
                      ).map((f) => {
                        const active = selectedFixture === f.filename;
                        return (
                          <button
                            key={f.filename}
                            type="button"
                            onClick={() => setSelectedFixture(f.filename)}
                            className={`w-full text-left px-[var(--space-3)] py-[var(--space-2)] flex items-center justify-between gap-[var(--space-3)] cursor-pointer border-l-2 ${
                              active
                                ? "bg-[var(--color-accent-soft)] border-l-[var(--color-accent)]"
                                : "bg-[var(--color-surface)] border-l-transparent hover:bg-[var(--color-hover)]"
                            }`}
                          >
                            <span className="min-w-0">
                              <span className="block font-code text-[length:var(--text-xs)] font-medium text-[var(--color-text)] truncate">
                                {f.filename}
                              </span>
                              <span className="block text-[length:var(--text-xs)] text-[var(--color-text-muted)] truncate">
                                {f.description}
                              </span>
                            </span>
                            <RiskLabel risk={inferFixtureRisk(f.filename, f.description)} />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {sourceMode === "upload" && (
                    <div className="space-y-[var(--space-2)]">
                      <input
                        id="plan-upload"
                        type="file"
                        accept=".json"
                        onChange={handleUpload}
                        className={inputClass}
                      />
                      {uploadedName && (
                        <p className="text-[length:var(--text-xs)] text-[var(--color-ok)] font-code">
                          Loaded: {uploadedName}
                        </p>
                      )}
                      {uploadError && (
                        <p className="text-[length:var(--text-xs)] text-[var(--color-danger)]">
                          {uploadError}
                        </p>
                      )}
                    </div>
                  )}

                  {sourceMode === "live" && (
                    <div className="space-y-[var(--space-2)]">
                      <input
                        type="text"
                        aria-label="Terraform directory"
                        value={terraformDir}
                        onChange={(e) => setTerraformDir(e.target.value)}
                        placeholder="MERIDIAN_TERRAFORM_DIR (allowlisted path)"
                        className={`${inputClass} font-code`}
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--space-2)]">
                        <input
                          type="text"
                          aria-label="Target GitHub repository"
                          value={targetRepo}
                          onChange={(e) => setTargetRepo(e.target.value)}
                          placeholder="owner/repo"
                          className={`${inputClass} font-code`}
                        />
                        <input
                          type="text"
                          aria-label="Target base branch"
                          value={targetBranch}
                          onChange={(e) => setTargetBranch(e.target.value)}
                          placeholder="main"
                          className={`${inputClass} font-code`}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </FormField>

              <FormField
                label="AI provider"
                htmlFor="scan-provider"
                hint="Falls back to simulated mode if no key is set."
              >
                <select
                  id="scan-provider"
                  value={llmProvider}
                  onChange={(e) => setLlmProvider(e.target.value)}
                  className={inputClass}
                >
                  <option value="mock">Simulated (offline mock)</option>
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                </select>
              </FormField>

              <FormField
                label="Dry run"
                htmlFor="scan-dry-run"
                hint="Simulate the PR without pushing to GitHub."
              >
                <label className="inline-flex items-center gap-[var(--space-2)] text-[length:var(--text-sm)] text-[var(--color-text)] cursor-pointer">
                  <input
                    id="scan-dry-run"
                    type="checkbox"
                    checked={dryRun}
                    onChange={(e) => setDryRun(e.target.checked)}
                  />
                  <span>Enabled (recommended)</span>
                </label>
              </FormField>

              <div className="py-[var(--space-4)] flex justify-end">
                <Button variant="primary" size="md" onClick={handleRun} disabled={!canRun}>
                  Run scan
                </Button>
              </div>
            </div>
          )}

          {/* After starting: plain vertical 6-stage list with timing & expandable logs */}
          {started && (
            <>
              <ol className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] divide-y divide-[var(--color-border)]">
                {STAGES.map((stage) => {
                  const status = stageStatuses[stage.id];
                  const message = stageMessages[stage.id];
                  const logs = stageLogs[stage.id] || [];
                  const duration = stageDurations[stage.id];
                  const open = Boolean(expandedLogs[stage.id]);

                  return (
                    <li
                      key={stage.id}
                      className="px-[var(--space-4)] py-[var(--space-3)] space-y-[var(--space-1)]"
                    >
                      <div className="flex items-center justify-between gap-[var(--space-3)]">
                        <div className="flex flex-wrap items-center gap-[var(--space-3)] min-w-0">
                          <span className="text-[length:var(--text-sm)] font-medium text-[var(--color-text)]">
                            {stage.id}. {stage.title}
                          </span>
                          <StatusText status={status} />
                        </div>
                        <span className="text-[length:var(--text-xs)] text-[var(--color-text-muted)] font-code tabular-nums shrink-0">
                          {duration !== undefined ? formatDurationMs(duration) : "—"}
                        </span>
                      </div>

                      {message && (
                        <p className="text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
                          {message}
                        </p>
                      )}

                      {logs.length > 0 && (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedLogs((p) => ({ ...p, [stage.id]: !p[stage.id] }))
                            }
                            aria-expanded={open}
                            className="text-[length:var(--text-xs)] text-[var(--color-accent)] hover:underline cursor-pointer"
                          >
                            {open ? "Hide logs" : `Show logs (${logs.length})`}
                          </button>
                          {open && (
                            <pre className="mt-[var(--space-2)] p-[var(--space-2)] border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-bg)] font-code text-[length:var(--text-xs)] text-[var(--color-text-muted)] overflow-x-auto max-h-[200px] leading-[var(--leading-code)]">
                              {logs.join("\n")}
                            </pre>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>

              {/* One clear result and one next action */}
              {finalRecord && finalKey && (
                <div
                  className={`border rounded-[var(--radius)] px-[var(--space-4)] py-[var(--space-3)] flex flex-wrap items-center justify-between gap-[var(--space-3)] ${
                    finalKey === "blocked" || finalKey === "failed"
                      ? "border-[var(--color-danger-border)] bg-[var(--color-danger-bg)]"
                      : finalKey === "needs_review" || finalKey === "drift"
                      ? "border-[var(--color-warn-border)] bg-[var(--color-warn-bg)]"
                      : "border-[var(--color-ok-border)] bg-[var(--color-ok-bg)]"
                  }`}
                >
                  <div className="space-y-[var(--space-1)] min-w-0">
                    <div className="flex flex-wrap items-center gap-[var(--space-2)]">
                      <StatusText status={finalKey} />
                      <span className="font-code text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
                        {finalRecord.id}
                      </span>
                    </div>
                    <p className="text-[length:var(--text-sm)] text-[var(--color-text)]">
                      {finalKey === "blocked"
                        ? "Destructive change blocked before PR creation. Review the diff before changing Terraform."
                        : finalKey === "needs_review"
                        ? "AI could not produce an automated patch. Review this run manually."
                        : finalKey === "in_sync"
                        ? "All checked resources match your Terraform code."
                        : finalKey === "failed"
                        ? finalRecord.error || "Scan failed."
                        : finalKey === "pr_created"
                        ? "Pull request created and awaiting human approval."
                        : "Drift detected and simulated pull request prepared."}
                    </p>
                  </div>

                  <ButtonLink href={`/reports/${finalRecord.id}`} variant="primary" size="md">
                    Open run detail
                  </ButtonLink>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
