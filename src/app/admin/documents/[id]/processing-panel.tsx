"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play, RotateCcw, Square } from "lucide-react";
import { toast } from "sonner";

import { DemoBadge, JobStatusBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Alert, Progress } from "@/components/ui/misc";
import { formatDateTime, formatNumber } from "@/lib/format";

import { cancelProcessing, retryFailedChunks, startProcessing } from "../actions";

const METHOD_LABEL: Record<string, string> = {
  parser: "Tabel teks PDF (tanpa AI)",
  mixed: "Teks + OCR (AI)",
  vision: "OCR pindaian (AI)",
  text: "Teks digital (AI)",
};

export interface JobView {
  id: string;
  status: string;
  method: string | null;
  pagesTotal: number;
  chunksTotal: number;
  chunksDone: number;
  journalsDetected: number;
  warnings: string[];
  errorMessage: string | null;
  aiModel: string | null;
  isDemo: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  failedRanges: string[];
  inputTokens: number;
  outputTokens: number;
}

type StepResponse =
  | {
      state: "continuing" | "completed";
      rows: number;
      detected: number;
      open: number;
      failed: number;
      chunksDone: number;
      chunksTotal: number;
    }
  | { state: "busy" | "idle" | "inactive"; jobStatus?: string }
  | { state: "error"; message: string; retryable: boolean; code: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ProcessingPanel({
  documentId,
  documentStatus,
  job,
  aiReady,
  aiMessage,
  canStart,
}: {
  documentId: string;
  documentStatus: string;
  job: JobView | null;
  aiReady: boolean;
  aiMessage: string | null;
  canStart: boolean;
}) {
  const router = useRouter();
  const [running, setRunning] = React.useState(false);
  const [log, setLog] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [live, setLive] = React.useState<{ done: number; total: number; detected: number } | null>(null);
  const stopRef = React.useRef(false);
  const [pending, startTransition] = React.useTransition();

  const addLog = (line: string) => setLog((l) => [`${new Date().toLocaleTimeString("id-ID")} — ${line}`, ...l].slice(0, 40));

  const drive = React.useCallback(
    async (jobId: string, total: number) => {
      setRunning(true);
      setError(null);
      stopRef.current = false;
      let consecutiveErrors = 0;
      let steps = 0;
      try {
        while (!stopRef.current) {
          let res: StepResponse;
          try {
            const r = await fetch(`/api/admin/extraction-jobs/${jobId}/step`, { method: "POST" });
            res = (await r.json()) as StepResponse;
          } catch {
            res = { state: "error", message: "Koneksi terputus.", retryable: true, code: "network" };
          }

          if (res.state === "continuing" || res.state === "completed") {
            consecutiveErrors = 0;
            steps += 1;
            setLive({ done: res.chunksDone, total: res.chunksTotal || total, detected: res.detected });
            addLog(`Bagian halaman selesai: ${res.rows} baris jurnal terdeteksi (total ${res.detected}).`);
            if (res.state === "completed") {
              toast.success(`Ekstraksi selesai: ${res.detected} baris jurnal siap diperiksa.`);
              addLog(res.failed ? `Selesai dengan ${res.failed} bagian gagal.` : "Ekstraksi selesai.");
              break;
            }
            if (steps % 3 === 0) router.refresh();
            continue;
          }
          if (res.state === "busy") {
            addLog("Bagian lain sedang diproses; menunggu…");
            await sleep(4000);
            continue;
          }
          if (res.state === "idle" || res.state === "inactive") {
            addLog("Tidak ada bagian halaman yang menunggu diproses.");
            break;
          }
          if (res.state !== "error") break;
          addLog(res.message);
          if (!res.retryable || ++consecutiveErrors >= 3) {
            setError(res.message);
            break;
          }
          await sleep(3000 * consecutiveErrors);
        }
      } finally {
        setRunning(false);
        router.refresh();
      }
    },
    [router],
  );

  function onStart() {
    startTransition(async () => {
      const res = await startProcessing(documentId);
      if (!res.ok) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Pemrosesan dimulai.");
      addLog(res.message ?? "Pemrosesan dimulai.");
      const data = res.data!;
      if (data.aiChunks === 0) {
        // The annex table was read directly; nothing is left for the AI driver.
        setLive({ done: data.chunks, total: data.chunks, detected: data.parserRows });
        router.refresh();
        return;
      }
      setLive({ done: data.chunks - data.aiChunks, total: data.chunks, detected: data.parserRows });
      router.refresh();
      void drive(data.jobId, data.chunks);
    });
  }

  async function onCancel() {
    stopRef.current = true;
    if (!job) return;
    const res = await cancelProcessing(job.id, documentId);
    if (res.ok) toast.success(res.message ?? "Dihentikan.");
    else toast.error(res.error);
    router.refresh();
  }

  async function onRetryFailed() {
    if (!job) return;
    const res = await retryFailedChunks(job.id, documentId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? "Dijadwalkan ulang.");
    router.refresh();
    void drive(job.id, job.chunksTotal);
  }

  const activeJob = job && ["queued", "extracting_text", "analyzing"].includes(job.status);
  const progressDone = live?.done ?? job?.chunksDone ?? 0;
  const progressTotal = live?.total ?? job?.chunksTotal ?? 0;
  const pct = progressTotal ? (progressDone / progressTotal) * 100 : 0;

  return (
    <section aria-labelledby="proses-ai" className="rounded-lg border border-line bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="proses-ai" className="text-xl font-semibold">Pemrosesan dokumen</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Tabel lampiran berformat standar (NO, Nama Jurnal, EISSN, Nama Penerbit, Peringkat) dibaca langsung dari teks PDF tanpa AI. Halaman lain dan format berbeda dibaca Claude API; halaman hasil pindai melalui OCR (vision). Semua hasil hanya masuk ke tabel pemeriksaan.
          </p>
        </div>
        {job ? (
          <div className="flex items-center gap-2">
            {job.isDemo ? <DemoBadge /> : null}
            <JobStatusBadge status={running ? "analyzing" : job.status} />
          </div>
        ) : null}
      </div>

      {!aiReady ? (
        <Alert tone="warning" title="AI belum dikonfigurasi" className="mt-4">
          {aiMessage} Dokumen dengan tabel lampiran berformat standar tetap dapat diproses tanpa AI; dokumen lain memerlukan AI.
        </Alert>
      ) : null}
      {error ? <Alert tone="danger" title="Pemrosesan berhenti" className="mt-4">{error}</Alert> : null}

      {job ? (
        <div className="mt-5 space-y-4">
          {progressTotal > 0 ? (
            <Progress value={pct} label={`${formatNumber(progressDone)} dari ${formatNumber(progressTotal)} bagian halaman`} />
          ) : null}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-ink-muted">Halaman</dt>
              <dd className="tabular font-medium">{formatNumber(job.pagesTotal)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Metode</dt>
              <dd className="font-medium">{METHOD_LABEL[job.method ?? ""] ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Baris jurnal terdeteksi</dt>
              <dd className="tabular font-medium">{formatNumber(live?.detected ?? job.journalsDetected)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Model</dt>
              <dd className="font-medium">{job.aiModel ?? "—"}</dd>
            </div>
          </dl>
          <p className="text-xs text-ink-muted">
            Dimulai {formatDateTime(job.startedAt)}
            {job.finishedAt ? ` · selesai ${formatDateTime(job.finishedAt)}` : ""}
            {job.inputTokens || job.outputTokens ? ` · token masuk ${formatNumber(job.inputTokens)}, keluar ${formatNumber(job.outputTokens)}` : ""}
          </p>
          {job.failedRanges.length > 0 ? (
            <Alert tone="warning" title="Sebagian halaman gagal diproses">
              Halaman {job.failedRanges.join(", ")}. {job.errorMessage}
            </Alert>
          ) : job.status === "failed" && job.errorMessage ? (
            <Alert tone="danger" title="Pemrosesan gagal">{job.errorMessage}</Alert>
          ) : null}
          {job.warnings.length > 0 ? (
            <details className="rounded-md border border-line bg-paper px-4 py-2 text-sm">
              <summary className="cursor-pointer font-medium text-navy-900">Catatan pemrosesan ({job.warnings.length})</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-muted">
                {job.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : (
        <p className="mt-4 text-sm text-ink-muted">Dokumen belum pernah diproses.</p>
      )}

      <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
        {activeJob && !running ? (
          <Button onClick={() => void drive(job!.id, job!.chunksTotal)} disabled={!aiReady}>
            <Play aria-hidden="true" /> Lanjutkan pemrosesan
          </Button>
        ) : null}
        {running ? (
          <Button variant="secondary" onClick={() => (stopRef.current = true)}>
            <Loader2 className="animate-spin" aria-hidden="true" /> Jeda setelah bagian ini
          </Button>
        ) : null}
        {activeJob ? (
          <ConfirmDialog
            trigger={<Button variant="ghost"><Square aria-hidden="true" /> Hentikan</Button>}
            title="Hentikan pemrosesan?"
            description="Bagian halaman yang belum diproses tidak akan dibaca. Baris yang sudah terdeteksi tetap tersimpan untuk diperiksa."
            confirmLabel="Hentikan"
            tone="danger"
            onConfirm={onCancel}
          />
        ) : null}
        {!activeJob && job?.failedRanges.length ? (
          <Button variant="secondary" onClick={onRetryFailed} disabled={!aiReady || running}>
            <RotateCcw aria-hidden="true" /> Proses ulang halaman gagal
          </Button>
        ) : null}
        {!activeJob && canStart ? (
          job ? (
            <ConfirmDialog
              trigger={<Button variant="secondary" disabled={pending}><RotateCcw aria-hidden="true" /> Proses ulang seluruh dokumen</Button>}
              title="Proses ulang seluruh dokumen?"
              description="Baris hasil pemrosesan sebelumnya yang belum diterapkan akan ditandai ditolak (tetap tersimpan untuk audit) dan diganti hasil baru."
              confirmLabel="Proses ulang"
              onConfirm={onStart}
            />
          ) : (
            <Button onClick={onStart} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
              {pending ? "Membaca teks PDF…" : "Mulai pemrosesan"}
            </Button>
          )
        ) : null}
        {documentStatus === "published" ? (
          <p className="text-sm text-ink-muted">Dokumen sudah diterbitkan; pemrosesan ulang dinonaktifkan untuk menjaga riwayat.</p>
        ) : null}
      </div>

      {log.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-navy-900">Log sesi ini</h3>
          <ol aria-live="polite" className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-md bg-paper p-3 font-mono text-xs text-ink-muted">
            {log.map((l, i) => (
              <li key={`${i}-${l}`}>{l}</li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
