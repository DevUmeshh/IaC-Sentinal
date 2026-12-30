"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  ExternalLink,
  FileJson,
  FolderGit2,
  GitPullRequest,
  Play,
  RotateCcw,
  UploadCloud,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Stepper, type StepItem } from "@/components/ui/Stepper";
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
import type {
  FixtureInfo,
  JsonValue,
  PipelineRunRecord,
  StageUpdatePayload,
} from "@/lib/types";

const BASE_STAGES: Array<{ id: number; title: string; description: string }> = [
  { id: 1, title: "Plan ingestion", description: "Parse Terraform plan JSON and list resource changes." },
  { id: 2, title: "Risk scoring", description: "Classify risk deterministically and compute a SHA-256 fingerprint." },
  { id: 3, title: "AI reasoning", description: "Generate explanation, root-cause hypothesis, and proposed patch." },
  { id: 4, title: "Sandbox staging", description: "Copy Terraform files to an isolated temporary directory." },
  { id: 5, title: "Validation checks", description: "Run format, syntax, and destructive-change guardrails." },
  { id: 6, title: "GitHub pull request", description: "Check for duplicate PRs and create or simulate a review PR." },
];

type SourceMode = "sample" | "upload" | "live";

const INITIAL_STEP_STATUS: Record<number, StepItem["status"]> = {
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

function inferFixtureRisk(filename: string, description: string): "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" {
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
  const [uploadedMeta, setUploadedMeta] = useState<{ size: number; terraformVersion: string } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [targetRepo, setTargetRepo] = useState("");
  const [targetBranch, setTargetBranch] = useState("main");
  const [terraformDir, setTerraformDir] = useState("");

  const [llmProvider, setLlmProvider] = useState("mock");
  const [dryRun, setDryRun] = useState(true);

  const [backendOffline, setBackendOffline] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const [isRunning, setIsRunning] = useState(false);
  const [stageStatuses, setStageStatuses] = useState<Record<number, StepItem["status"]>>(INITIAL_STEP_STATUS);
  const [stageMessages, setStageMessages] = useState<Record<number, string>>({});
  const [stageLogs, setStageLogs] = useState<Record<number, string[]>>({});
  const [stageStartMs, setStageStartMs] = useState<Record<number, number>>({});
  const [stageDurations, setStageDurations] = useState<Record<number, number>>({});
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
        setBackendOffline(healthRes.status === "rejected");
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

  const resetRun = () => {
    stopConnections();
    setIsRunning(false);
    setLaunchError(null);
    setStageStatuses(INITIAL_STEP_STATUS);
    setStageMessages({});
    setStageLogs({});
    setStageStartMs({});
    setStageDurations({});
    stageStartRef.current = {};
    setFinalRecord(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const data = await uploadPlanFile(file);
      setUploadedPlan(data.plan_content);
      setUploadedName(file.name);
      setUploadedMeta({
        size: data.size,
        terraformVersion: data.terraform_version || "unknown",
      });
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
        next[5] = "quarantined";
        next[6] = "skipped";
      } else if (full.status === "NEEDS_HUMAN_REVIEW") {
        next[1] = "completed";
        next[2] = "completed";
        next[3] = "failed";
        next[4] = "skipped";
        next[5] = "skipped";
        next[6] = "skipped";
      } else if (full.status === "FAILED") {
        const runningEntry = Object.entries(next).find(([, st]) => st === "running");
        const failStage = runningEntry ? Number(runningEntry[0]) : 6;
        next[failStage] = "failed";
        if (full.error) {
          setStageMessages((m) => ({ ...m, [failStage]: full.error || "Execution failed" }));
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

    // Backfill stage logs from persisted record logs when WS missed events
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

  const startPollingFallback = (runId: string) => {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      try {
        const full = await fetchReport(runId);
        syncFromRecord(full);
      } catch {
        // Keep trying until terminal
      }
    }, 1200);
  };

  const handleStart = async () => {
    resetRun();
    setIsRunning(true);
    setBackendOffline(false);

    const now = Date.now();
    stageStartRef.current = { 1: now };
    setStageStartMs({ 1: now });
    setStageStatuses({ ...INITIAL_STEP_STATUS, 1: "running" });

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

      startPollingFallback(record.id);

      const apiBase = getApiBaseUrl();
      let wsUrl: string;
      if (apiBase) {
        const wsProtocol = apiBase.startsWith("https") ? "wss:" : "ws:";
        wsUrl = `${wsProtocol}//${apiBase.replace(/^https?:\/\//, "")}/ws/pipeline/${record.id}`;
      } else {
        const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        wsUrl = `${wsProtocol}//${window.location.host}/ws/pipeline/${record.id}`;
      }

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as StageUpdatePayload;
          const stageNum = payload.stage;
          const eventTs = Date.parse(payload.timestamp) || Date.now();

          if (stageNum > 0) {
            if (payload.status === "running" && !stageStartRef.current[stageNum]) {
              stageStartRef.current[stageNum] = eventTs;
              setStageStartMs((p) => ({ ...p, [stageNum]: eventTs }));
            } else if (
              ["completed", "failed", "quarantined", "blocked"].includes(payload.status)
            ) {
              const started = stageStartRef.current[stageNum] || eventTs;
              const elapsed = Math.max(0, eventTs - started);
              setStageDurations((p) => ({ ...p, [stageNum]: elapsed }));
            }

            setStageStatuses((prev) => {
              const next = { ...prev, [stageNum]: payload.status as StepItem["status"] };
              for (let i = 1; i < stageNum; i++) {
                if (next[i] === "running" || next[i] === "pending") {
                  next[i] = "completed";
                }
              }
              return next;
            });
            setStageMessages((prev) => ({ ...prev, [stageNum]: payload.message }));
            setStageLogs((prev) => ({
              ...prev,
              [stageNum]: [
                ...(prev[stageNum] || []),
                `[${payload.status.toUpperCase()}] ${payload.message}`,
              ],
            }));
          } else if (payload.status === "failed") {
            setStageStatuses((prev) => ({ ...prev, 1: "failed" }));
            setStageMessages((prev) => ({ ...prev, 1: payload.message }));
          }

          const isTerminal =
            (stageNum === 6 &&
              ["completed", "failed", "quarantined", "blocked", "skipped"].includes(
                payload.status
              )) ||
            ["quarantined", "blocked", "failed"].includes(payload.status) ||
            (stageNum === 2 && payload.message.toLowerCase().includes("no drift"));

          if (isTerminal) {
            fetchReport(record.id)
              .then((full) => syncFromRecord(full))
              .catch(() => setIsRunning(false));
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => startPollingFallback(record.id);
      ws.onclose = () => startPollingFallback(record.id);
    } catch (err) {
      setIsRunning(false);
      setStageStatuses({ ...INITIAL_STEP_STATUS, 1: "failed" });
      setLaunchError(err instanceof Error ? err.message : "Could not start scan.");
    }
  };

  const canStart =
    !isRunning &&
    (sourceMode === "sample"
      ? Boolean(selectedFixture)
      : sourceMode === "upload"
      ? Boolean(uploadedPlan)
      : Boolean(terraformDir.trim()));

  const stepItems: StepItem[] = BASE_STAGES.map((s) => ({
    ...s,
    status: stageStatuses[s.id],
    message: stageMessages[s.id],
    durationMs:
      stageDurations[s.id] !== undefined
        ? stageDurations[s.id]
        : stageStatuses[s.id] === "running" && stageStartMs[s.id]
        ? undefined
        : undefined,
    logs: stageLogs[s.id],
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Run scan
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Choose a Terraform plan source, set options, and follow each validation stage in real time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="md" onClick={resetRun} disabled={isRunning}>
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Reset
          </Button>
          <Button variant="primary" size="md" onClick={handleStart} disabled={!canStart}>
            <Play className="w-4 h-4" aria-hidden="true" />
            {isRunning ? "Running…" : "Run scan"}
          </Button>
        </div>
      </div>

      {backendOffline && (
        <ErrorState
          offline
          message="Could not connect to the FastAPI backend to load fixtures and settings."
          onRetry={() => window.location.reload()}
        />
      )}

      {launchError && <ErrorState title="Scan could not start" message={launchError} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 3-Step Configuration */}
        <div className="lg:col-span-5 space-y-5">
          {/* Step 1: Choose source */}
          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                1. Choose source
              </h2>
            </CardHeader>
            <div className="p-5 space-y-4">
              <div
                role="tablist"
                aria-label="Plan source"
                className="grid grid-cols-3 gap-1.5 p-1 rounded-[6px] bg-[var(--bg-subtle)] border border-[var(--border-default)]"
              >
                {[
                  { id: "sample" as const, label: "Sample plan", icon: FileJson },
                  { id: "upload" as const, label: "Upload JSON", icon: UploadCloud },
                  { id: "live" as const, label: "Live AWS", icon: Cloud },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = sourceMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => {
                        setSourceMode(tab.id);
                        setLaunchError(null);
                      }}
                      className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-[5px] text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)]"
                          : "text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {sourceMode === "sample" && (
                <div className="space-y-2">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Simulated Terraform plans bundled with the project for offline testing.
                  </p>
                  <div className="space-y-2">
                    {(fixtures.length > 0
                      ? fixtures
                      : [
                          {
                            filename: "update_plan.json",
                            description: "S3 tag attribute drift",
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
                          className={`w-full text-left px-3.5 py-2.5 rounded-[6px] border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                            active
                              ? "border-[var(--action-primary)] bg-[var(--action-soft)]"
                              : "border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-code text-xs font-medium text-[var(--text-primary)] truncate">
                              {f.filename}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)] truncate">
                              {f.description}
                            </div>
                          </div>
                          <Badge
                            variant="risk"
                            risk={inferFixtureRisk(f.filename, f.description)}
                            size="sm"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {sourceMode === "upload" && (
                <div className="space-y-3">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Upload the JSON file generated by{" "}
                    <code className="font-code px-1 py-0.5 bg-[var(--bg-subtle)] rounded-[4px]">
                      terraform show -json tfplan
                    </code>
                    .
                  </p>
                  <label
                    htmlFor="plan-file-input"
                    className={`block border border-dashed rounded-[8px] px-4 py-8 text-center cursor-pointer transition-colors ${
                      uploadedName
                        ? "border-[var(--status-sync)] bg-[var(--status-sync-bg)]"
                        : "border-[var(--border-strong)] bg-[var(--bg-page)] hover:border-[var(--action-primary)]"
                    }`}
                  >
                    <UploadCloud
                      className="w-6 h-6 mx-auto text-[var(--text-secondary)]"
                      aria-hidden="true"
                    />
                    <span className="block text-sm font-medium text-[var(--text-primary)] mt-2">
                      {uploadedName ? uploadedName : "Select a Terraform plan .json file"}
                    </span>
                    <span className="block text-xs text-[var(--text-secondary)] mt-1">
                      {uploadedMeta
                        ? `Terraform ${uploadedMeta.terraformVersion} · ${(uploadedMeta.size / 1024).toFixed(1)} KB`
                        : "Only .json files up to your server limit"}
                    </span>
                    <input
                      id="plan-file-input"
                      type="file"
                      accept=".json"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                  {uploadError && (
                    <p className="text-xs text-[var(--status-critical)]">{uploadError}</p>
                  )}
                </div>
              )}

              {sourceMode === "live" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-[6px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-xs text-[var(--text-secondary)] flex items-start gap-2">
                    <FolderGit2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Runs <code className="font-code text-[var(--text-primary)]">terraform plan</code>{" "}
                      inside an allowlisted server directory. Never runs{" "}
                      <code className="font-code text-[var(--text-primary)]">apply</code>.
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="live-tf-dir" className="text-xs font-medium text-[var(--text-primary)] block">
                      Terraform directory (allowlisted)
                    </label>
                    <input
                      id="live-tf-dir"
                      type="text"
                      value={terraformDir}
                      onChange={(e) => setTerraformDir(e.target.value)}
                      placeholder="Set MERIDIAN_TERRAFORM_DIR in .env"
                      className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm font-code text-[var(--text-primary)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="live-repo" className="text-xs font-medium text-[var(--text-primary)] block">
                        GitHub repository
                      </label>
                      <input
                        id="live-repo"
                        type="text"
                        value={targetRepo}
                        onChange={(e) => setTargetRepo(e.target.value)}
                        placeholder="owner/repo"
                        className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm font-code text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="live-branch" className="text-xs font-medium text-[var(--text-primary)] block">
                        Base branch
                      </label>
                      <input
                        id="live-branch"
                        type="text"
                        value={targetBranch}
                        onChange={(e) => setTargetBranch(e.target.value)}
                        placeholder="main"
                        className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm font-code text-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Step 2: Choose options */}
          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                2. Choose options
              </h2>
            </CardHeader>
            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="scan-llm-provider" className="text-sm font-medium text-[var(--text-primary)] block">
                  AI analysis provider
                </label>
                <select
                  id="scan-llm-provider"
                  value={llmProvider}
                  onChange={(e) => setLlmProvider(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
                >
                  <option value="mock">Simulated (offline deterministic mock)</option>
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                </select>
                <p className="text-xs text-[var(--text-secondary)]">
                  If an API key is missing, the backend falls back to simulated mode.
                </p>
              </div>

              <label
                htmlFor="scan-dry-run"
                className="flex items-start justify-between gap-4 p-3.5 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-page)] cursor-pointer"
              >
                <div className="space-y-0.5">
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    Dry run (recommended)
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Simulate the Pull Request payload without pushing branches to GitHub.
                  </div>
                </div>
                <input
                  id="scan-dry-run"
                  type="checkbox"
                  checked={dryRun}
                  onChange={(e) => setDryRun(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[var(--action-primary)]"
                />
              </label>

              <Button
                variant="primary"
                size="lg"
                onClick={handleStart}
                disabled={!canStart}
                className="w-full"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                {isRunning ? "Running 6 stages…" : "3. Run scan"}
              </Button>
            </div>
          </Card>
        </div>

        {/* Right: Vertical 6-Stage Stepper + Outcome Card */}
        <div className="lg:col-span-7 space-y-5">
          {finalRecord && TERMINAL_STATUSES.includes(finalRecord.status) && (
            <div
              className={`rounded-[8px] border p-5 space-y-3 ${
                finalRecord.status === "QUARANTINED" ||
                finalRecord.status === "BLOCKED" ||
                finalRecord.status === "NEEDS_HUMAN_REVIEW"
                  ? "border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]"
                  : finalRecord.status === "FAILED"
                  ? "border-[var(--status-critical-border)] bg-[var(--status-critical-bg)]"
                  : "border-[var(--status-sync-border)] bg-[var(--status-sync-bg)]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {finalRecord.status === "SUCCESS" || finalRecord.status === "NO_DRIFT" ? (
                    <CheckCircle2 className="w-5 h-5 text-[var(--status-sync)] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        finalRecord.status === "FAILED"
                          ? "text-[var(--status-critical)]"
                          : "text-[var(--status-warning)]"
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {finalRecord.status === "QUARANTINED"
                        ? "Quarantined — destructive change blocked"
                        : finalRecord.status === "NEEDS_HUMAN_REVIEW"
                        ? "Needs human review — no automated patch applied"
                        : finalRecord.status === "NO_DRIFT"
                        ? "No drift found"
                        : finalRecord.status === "FAILED"
                        ? "Scan failed"
                        : "Run complete"}
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      {finalRecord.status === "QUARANTINED"
                        ? "This plan deletes or replaces infrastructure. Automated PR creation was stopped so a human engineer can review the Code vs Cloud diff and decide how to proceed."
                        : finalRecord.status === "NEEDS_HUMAN_REVIEW"
                        ? finalRecord.error || "AI analysis could not produce a safe automated patch. Inspect the drift manually."
                        : finalRecord.status === "FAILED"
                        ? finalRecord.error || "One of the pipeline stages failed."
                        : finalRecord.status === "NO_DRIFT"
                        ? "Checked resources already match your Terraform configuration."
                        : finalRecord.pr_result?.action === "SIMULATED_PR"
                        ? "Dry run completed. A simulated Pull Request payload is ready to inspect."
                        : finalRecord.pr_result?.action === "SUPPRESSED_DUPLICATE"
                        ? "An open Pull Request already exists for this drift fingerprint."
                        : "Pull Request created and waiting for human approval."}
                    </p>
                  </div>
                </div>

                <ButtonLink href={`/reports/${finalRecord.id}`} variant="primary" size="sm">
                  {finalRecord.status === "QUARANTINED" ? "Review quarantined diff" : "View run details"}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </ButtonLink>
              </div>

              {finalRecord.pr_result?.pr_url &&
                finalRecord.status === "SUCCESS" &&
                finalRecord.pr_result.action !== "SIMULATED_PR" && (
                  <a
                    href={finalRecord.pr_result.pr_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--action-primary)] hover:underline"
                  >
                    <GitPullRequest className="w-4 h-4" aria-hidden="true" />
                    <span>{finalRecord.pr_result.pr_url}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
            </div>
          )}

          <Card>
            <CardHeader>
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Pipeline progress
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  {finalRecord ? (
                    <>
                      Run <span className="font-code">{finalRecord.id}</span> · Logs are collapsed under each stage.
                    </>
                  ) : (
                    "Start a scan to see live progress across all 6 stages."
                  )}
                </p>
              </div>
              {finalRecord && <Badge variant="status" status={finalRecord.status} size="sm" />}
            </CardHeader>
            <Stepper steps={stepItems} />
          </Card>
        </div>
      </div>
    </div>
  );
}
