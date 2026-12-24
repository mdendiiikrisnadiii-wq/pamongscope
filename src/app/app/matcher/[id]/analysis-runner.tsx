"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Loader2, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";

import { retryAnalysis } from "../actions";

type Step = { state: string; message?: string; retryable?: boolean };

const STAGES = [
  { key: "analyzing", label: "Membaca dan menganalisis artikel" },
  { key: "matching", label: "Mencari dan menilai kandidat jurnal di database internal" },
] as const;

export function AnalysisRunner({ analysisId, initialStatus, initialError }: { analysisId: string; initialStatus: string; initialError: string | null }) {
  const router = useRouter();
  const [stage, setStage] = React.useState(initialStatus);
  const [error, setError] = React.useState<{ message: string; retryable: boolean } | null>(
    initialStatus === "failed" ? { message: initialError ?? "Analisis gagal.", retryable: true } : null,
  );
  const running = React.useRef(false);

  const drive = React.useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      for (let i = 0; i < 6; i++) {
        const res = await fetch(`/api/matcher/${analysisId}/step`, { method: "POST" });
        const body = (await res.json().catch(() => ({ state: "failed", message: "Respons server tidak valid.", retryable: true }))) as Step;
        if (body.state === "analyzing" || body.state === "matching") {
          setStage(body.state);
          continue;
        }
        if (body.state === "failed") {
          setError({ message: body.message ?? "Analisis gagal.", retryable: body.retryable ?? false });
          return;
        }
        router.refresh();
        return;
      }
    } catch {
      setError({ message: "Koneksi terputus. Periksa jaringan lalu lanjutkan.", retryable: true });
    } finally {
      running.current = false;
    }
  }, [analysisId, router]);

  // Start driving the pipeline after mount; the timer also absorbs StrictMode's double effect run.
  React.useEffect(() => {
    if (initialStatus !== "analyzing" && initialStatus !== "matching") return;
    const t = window.setTimeout(() => void drive(), 0);
    return () => window.clearTimeout(t);
  }, [drive, initialStatus]);

  const currentIndex = stage === "matching" ? 1 : 0;

  return (
    <section aria-labelledby="run-h" className="rounded-lg border border-line bg-white p-6 shadow-card">
      <h2 id="run-h" className="text-lg font-semibold">Proses analisis</h2>
      <ol className="mt-4 space-y-3" aria-live="polite">
        {STAGES.map((s, i) => {
          const done = i < currentIndex;
          const active = i === currentIndex && !error;
          return (
            <li key={s.key} className="flex items-center gap-3 text-sm">
              {done ? (
                <CheckCircle2 className="size-5 text-success-700" aria-hidden="true" />
              ) : active ? (
                <Loader2 className="size-5 animate-spin text-navy-700" aria-hidden="true" />
              ) : (
                <Circle className="size-5 text-line-strong" aria-hidden="true" />
              )}
              <span className={active ? "font-medium text-navy-900" : done ? "text-ink" : "text-ink-muted"}>
                {s.label}
                <span className="sr-only">{done ? " — selesai" : active ? " — sedang berjalan" : " — menunggu"}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {!error ? <p className="mt-4 text-xs text-ink-muted">Biasanya 30–90 detik. Halaman ini boleh tetap terbuka; jika tertutup, proses dapat dilanjutkan dari riwayat analisis.</p> : null}
      {error ? (
        <div className="mt-4 space-y-3">
          <Alert tone="danger" title="Proses terhenti">{error.message}</Alert>
          {error.retryable ? (
            <Button
              type="button"
              variant="secondary"
              onClick={async () => {
                setError(null);
                await retryAnalysis(analysisId);
                void drive();
              }}
            >
              <RotateCcw aria-hidden="true" /> Lanjutkan proses
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
