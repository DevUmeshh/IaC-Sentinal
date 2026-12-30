"use client";

import React, { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { StatusText } from "@/components/ui/StatusText";
import { RiskLabel } from "@/components/ui/RiskLabel";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  fetchConfig,
  getStoredAdminKey,
  setStoredAdminKey,
  updateConfig,
} from "@/lib/api";
import type { ConfigResponse } from "@/lib/types";

function SecretLabel({ set }: { set?: boolean }) {
  return (
    <StatusText status={set ? "pass" : "not_run"} label={set ? "Configured" : "Not set"} />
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
    const stored = getStoredAdminKey();
    if (stored) queueMicrotask(() => setAdminKey(stored));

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
        if (active) setLoadError(err instanceof Error ? err.message : "Could not load settings.");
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
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full max-w-[420px] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[length:var(--text-sm)] text-[var(--color-text)]";

  return (
    <div className="flex-1 flex flex-col">
      <PageHeader
        title="Settings"
        description="Session settings apply in memory until backend restart. Secrets show only Configured or Not set."
        action={saved ? <StatusText status="pass" label="Saved" /> : undefined}
      />

      <div className="app-container py-[var(--space-6)]">
        <div className="max-w-[820px] space-y-[var(--space-6)]">
          {loadError && (
            <ErrorState
              offline
              message={loadError}
              onRetry={() => window.location.reload()}
            />
          )}
          {saveError && <ErrorState title="Could not save settings" message={saveError} />}

          {loading ? (
            <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] p-[var(--space-4)]">
              <Skeleton lines={8} />
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-[var(--space-6)]">
              {/* Section: AI */}
              <section className="space-y-[var(--space-2)]">
                <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--color-text)]">
                  AI analysis
                </h2>
                <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] px-[var(--space-4)]">
                  <FormField label="Provider" htmlFor="set-provider">
                    <select
                      id="set-provider"
                      value={llmProvider}
                      onChange={(e) => setLlmProvider(e.target.value)}
                      className={inputClass}
                    >
                      <option value="mock">Simulated (offline mock)</option>
                      <option value="gemini">Google Gemini</option>
                      <option value="openai">OpenAI</option>
                    </select>
                  </FormField>

                  <FormField label="Model" htmlFor="set-model">
                    <input
                      id="set-model"
                      type="text"
                      value={llmModel}
                      onChange={(e) => setLlmModel(e.target.value)}
                      className={`${inputClass} font-code`}
                    />
                  </FormField>

                  <FormField
                    label="Gemini API key"
                    htmlFor="set-gemini"
                    status={<SecretLabel set={config?.has_gemini_key} />}
                  >
                    <input
                      id="set-gemini"
                      type="password"
                      autoComplete="off"
                      value={geminiKey}
                      onChange={(e) => setGeminiKey(e.target.value)}
                      placeholder="Leave blank to keep current value"
                      className={inputClass}
                    />
                  </FormField>

                  <FormField
                    label="OpenAI API key"
                    htmlFor="set-openai"
                    status={<SecretLabel set={config?.has_openai_key} />}
                  >
                    <input
                      id="set-openai"
                      type="password"
                      autoComplete="off"
                      value={openaiKey}
                      onChange={(e) => setOpenaiKey(e.target.value)}
                      placeholder="Leave blank to keep current value"
                      className={inputClass}
                    />
                  </FormField>
                </div>
              </section>

              {/* Section: GitHub */}
              <section className="space-y-[var(--space-2)]">
                <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--color-text)]">
                  GitHub
                </h2>
                <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] px-[var(--space-4)]">
                  <FormField label="Repository" htmlFor="set-repo" hint="Format: owner/repo">
                    <input
                      id="set-repo"
                      type="text"
                      value={githubRepo}
                      onChange={(e) => setGithubRepo(e.target.value)}
                      placeholder="owner/repo"
                      className={`${inputClass} font-code`}
                    />
                  </FormField>

                  <FormField
                    label="GitHub token"
                    htmlFor="set-gh-token"
                    status={<SecretLabel set={config?.has_github_token} />}
                  >
                    <input
                      id="set-gh-token"
                      type="password"
                      autoComplete="off"
                      value={githubToken}
                      onChange={(e) => setGithubToken(e.target.value)}
                      placeholder="Leave blank to keep current value"
                      className={inputClass}
                    />
                  </FormField>

                  <FormField label="Terraform directory" hint="Configured via MERIDIAN_TERRAFORM_DIR.">
                    <span className="font-code text-[length:var(--text-xs)] text-[var(--color-text)]">
                      {config?.default_terraform_dir || "Not set"}
                    </span>
                  </FormField>
                </div>
              </section>

              {/* Section: Access & risk policy */}
              <section className="space-y-[var(--space-2)]">
                <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--color-text)]">
                  Security and policy
                </h2>
                <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] px-[var(--space-4)]">
                  <FormField
                    label="Admin key"
                    htmlFor="set-admin"
                    hint="Stored in this tab only as X-Admin-Key."
                    status={<SecretLabel set={config?.admin_auth_required} />}
                  >
                    <input
                      id="set-admin"
                      type="password"
                      autoComplete="off"
                      value={adminKey}
                      onChange={(e) => setAdminKey(e.target.value)}
                      placeholder={config?.admin_auth_required ? "Required" : "Not enforced on localhost"}
                      className={inputClass}
                    />
                  </FormField>

                  <FormField label="Blocked actions" hint="Always blocked before PR creation.">
                    <div className="flex flex-wrap gap-[var(--space-3)]">
                      {(config?.critical_actions || []).map((act) => (
                        <span
                          key={act}
                          className="inline-flex items-center gap-[var(--space-2)] font-code text-[length:var(--text-xs)] text-[var(--color-text)]"
                        >
                          {act} <RiskLabel risk="CRITICAL" />
                        </span>
                      ))}
                    </div>
                  </FormField>

                  <FormField label="High-risk types" hint="Enforced in backend code.">
                    <div className="flex flex-wrap gap-x-[var(--space-3)] gap-y-[var(--space-1)] font-code text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
                      {(config?.high_risk_resources || []).map((res) => (
                        <span key={res}>{res}</span>
                      ))}
                    </div>
                  </FormField>
                </div>
              </section>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="md" disabled={saving || Boolean(loadError)}>
                  {saving ? "Saving…" : "Save settings"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
