"use client";

import React, { useEffect, useState } from "react";
import { Check, Save } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  fetchConfig,
  getStoredAdminKey,
  setStoredAdminKey,
  updateConfig,
} from "@/lib/api";
import type { ConfigResponse } from "@/lib/types";

function SecretStatus({ configured }: { configured?: boolean }) {
  return (
    <Badge
      variant="status"
      status={configured ? "PASS" : "NOT_RUN"}
      size="sm"
    >
      {configured ? "Configured" : "Not set"}
    </Badge>
  );
}

export default function SettingsPage() {
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [llmProvider, setLlmProvider] = useState("mock");
  const [llmModel, setLlmModel] = useState("gemini-2.5-flash");
  const [githubRepo, setGithubRepo] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [openaiKey, setOpenaiKey] = useState("");
  const [githubToken, setGithubToken] = useState("");
  const [adminKey, setAdminKey] = useState("");

  useEffect(() => {
    let active = true;
    const storedKey = getStoredAdminKey();
    if (storedKey) {
      queueMicrotask(() => setAdminKey(storedKey));
    }
    fetchConfig()
      .then((data) => {
        if (!active) return;
        setConfig(data);
        setLlmProvider(data.llm_provider);
        setLlmModel(data.llm_model);
        setGithubRepo(data.github_repository);
        setLoadError(null);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : "Failed to load settings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    setStoredAdminKey(adminKey);

    try {
      const updated = await updateConfig({
        llm_provider: llmProvider,
        llm_model: llmModel,
        github_repository: githubRepo,
        ...(geminiKey ? { gemini_api_key: geminiKey } : {}),
        ...(openaiKey ? { openai_api_key: openaiKey } : {}),
        ...(githubToken ? { github_token: githubToken } : {}),
      });
      setConfig(updated);
      setGeminiKey("");
      setOpenaiKey("");
      setGithubToken("");
      setSaved(true);
      setTimeout(() => setSaved(false), 3500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 max-w-4xl">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-52 w-full" />
        <Skeleton className="h-52 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Settings
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Configure AI providers, GitHub integration, and review the enforced risk policy.
          </p>
        </div>

        {saved && (
          <Badge variant="status" status="PASS" size="md">
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Saved for current session
          </Badge>
        )}
      </div>

      {loadError && (
        <ErrorState
          offline
          message={loadError}
          onRetry={() => window.location.reload()}
        />
      )}

      {saveError && <ErrorState title="Could not save settings" message={saveError} />}

      <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-subtle)] px-4 py-3 text-sm text-[var(--text-secondary)]">
        Changes saved here apply to the running backend process in memory. For permanent
        configuration, add values to your server <code className="font-code">.env</code> file
        (see <code className="font-code">.env.example</code>). Secrets are never returned by the API.
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Group 1: AI Provider */}
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                AI analysis
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Choose which model explains drift and suggests Terraform patches.
              </p>
            </div>
          </CardHeader>
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="settings-provider" className="text-sm font-medium text-[var(--text-primary)] block">
                Provider
              </label>
              <select
                id="settings-provider"
                value={llmProvider}
                onChange={(e) => setLlmProvider(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              >
                <option value="mock">Simulated (offline mock)</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-model" className="text-sm font-medium text-[var(--text-primary)] block">
                Model identifier
              </label>
              <input
                id="settings-model"
                type="text"
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                placeholder="gemini-2.5-flash"
                className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm font-code text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="settings-gemini-key" className="text-sm font-medium text-[var(--text-primary)]">
                  Gemini API key
                </label>
                <SecretStatus configured={config?.has_gemini_key} />
              </div>
              <input
                id="settings-gemini-key"
                type="password"
                autoComplete="off"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="Enter a new key to replace"
                className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="settings-openai-key" className="text-sm font-medium text-[var(--text-primary)]">
                  OpenAI API key
                </label>
                <SecretStatus configured={config?.has_openai_key} />
              </div>
              <input
                id="settings-openai-key"
                type="password"
                autoComplete="off"
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                placeholder="Enter a new key to replace"
                className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>
        </Card>

        {/* Group 2: GitHub Integration */}
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                GitHub integration
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Target repository where validated remediation branches and Pull Requests are opened.
              </p>
            </div>
          </CardHeader>
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="settings-repo" className="text-sm font-medium text-[var(--text-primary)] block">
                Repository (owner/repo)
              </label>
              <input
                id="settings-repo"
                type="text"
                value={githubRepo}
                onChange={(e) => setGithubRepo(e.target.value)}
                placeholder="owner/repo"
                className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm font-code text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="settings-github-token" className="text-sm font-medium text-[var(--text-primary)]">
                  GitHub token
                </label>
                <SecretStatus configured={config?.has_github_token} />
              </div>
              <input
                id="settings-github-token"
                type="password"
                autoComplete="off"
                value={githubToken}
                onChange={(e) => setGithubToken(e.target.value)}
                placeholder="Enter a new token to replace"
                className="w-full px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="md:col-span-2 text-xs text-[var(--text-secondary)]">
              Default Terraform workspace:{" "}
              <span className="font-code text-[var(--text-primary)]">
                {config?.default_terraform_dir || "Not set"}
              </span>
            </div>
          </div>
        </Card>

        {/* Group 3: Admin Authentication */}
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Admin access
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Stored only in this browser tab session and sent as{" "}
                <code className="font-code">X-Admin-Key</code> for write actions.
              </p>
            </div>
            <SecretStatus configured={config?.admin_auth_required} />
          </CardHeader>
          <div className="p-5">
            <label htmlFor="settings-admin-key" className="text-sm font-medium text-[var(--text-primary)] block mb-1.5">
              Admin key (optional unless server requires it)
            </label>
            <input
              id="settings-admin-key"
              type="password"
              autoComplete="off"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
              placeholder={
                config?.admin_auth_required
                  ? "Required to save changes or delete runs"
                  : "Not enforced on localhost"
              }
              className="w-full max-w-md px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
            />
          </div>
        </Card>

        {/* Group 4: Enforced Risk Policy (Read-only) */}
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Risk policy
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Enforced deterministically in backend code (not editable from the browser).
              </p>
            </div>
          </CardHeader>
          <div className="p-5 space-y-4 text-sm">
            <div>
              <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                Critical actions (always quarantined)
              </div>
              <div className="flex flex-wrap gap-2">
                {(config?.critical_actions || []).map((act) => (
                  <Badge key={act} variant="risk" risk="CRITICAL" size="sm">
                    {act}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                High-risk resource types
              </div>
              <div className="flex flex-wrap gap-2">
                {(config?.high_risk_resources || []).map((res) => (
                  <span
                    key={res}
                    className="font-code text-xs px-2.5 py-1 rounded-[6px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--text-primary)]"
                  >
                    {res}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="md" disabled={saving || Boolean(loadError)}>
            <Save className="w-4 h-4" aria-hidden="true" />
            {saving ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
