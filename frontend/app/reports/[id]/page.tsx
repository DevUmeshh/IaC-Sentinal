"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { DiffViewer } from "@/components/ui/DiffViewer";
import { Dialog } from "@/components/ui/Dialog";
import { ButtonLink } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { deleteReport, fetchReport } from "@/lib/api";
import type { PipelineRunRecord } from "@/lib/types";

function RunDetailContent() {
  const params = useParams();
  const router = useRouter();
  const runId = params.id as string;

  const [run, setRun] = useState<PipelineRunRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!runId) return;
    let active = true;
    fetchReport(runId)
      .then((data) => {
        if (active) {
          setRun(data);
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

  const handleDelete = async () => {
    if (!run) return;
    setDeleting(true);
    try {
      await deleteReport(run.id);
      router.push("/reports");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete run.");
      setConfirmOpen(false);
      setDeleting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col">
      <PageHeader
        title={runId || "Run detail"}
        description={run ? `Plan: ${run.plan_name}` : "Run details"}
        action={
          <ButtonLink href="/reports" variant="secondary" size="md">
            ← Run history
          </ButtonLink>
        }
      />

      <div className="app-container py-[var(--space-4)] space-y-[var(--space-4)]">
        {loading ? (
          <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] p-[var(--space-4)]">
            <Skeleton lines={8} />
          </div>
        ) : error || !run ? (
          <ErrorState
            offline={Boolean(error?.toLowerCase().includes("fetch"))}
            title="Run unavailable"
            message={error || `Run ${runId} was not found.`}
          />
        ) : (
          <div className="border border-[var(--color-border)] rounded-[var(--radius)] bg-[var(--color-surface)] overflow-hidden">
            <DiffViewer run={run} onDelete={() => setConfirmOpen(true)} />
          </div>
        )}
      </div>

      <Dialog
        open={confirmOpen}
        title="Delete run?"
        description={run ? `Permanently delete ${run.id} from run history?` : ""}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

export default function RunDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="app-container py-[var(--space-6)]">
          <Skeleton lines={6} />
        </div>
      }
    >
      <RunDetailContent />
    </Suspense>
  );
}
