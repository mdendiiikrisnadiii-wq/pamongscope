import type { Metadata } from "next";
import Link from "next/link";
import { Cpu } from "lucide-react";

import { DemoBadge, JobStatusBadge } from "@/components/admin/status-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState, Progress } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getAIStatus } from "@/lib/ai";
import { requireAdmin } from "@/lib/auth/dal";
import { formatDateTime, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "AI Document Processing" };

export default async function ProcessingPage() {
  await requireAdmin();
  const supabase = await createClient();
  const ai = getAIStatus();
  const [{ data: jobs }, { data: logs }] = await Promise.all([
    supabase
      .from("accreditation_extraction_jobs")
      .select("id, document_id, status, method, pages_total, chunks_total, chunks_done, journals_detected, error_message, ai_model, is_demo, created_at, finished_at, accreditation_documents(internal_number, title, decree_number)")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("ai_processing_logs")
      .select("id, feature, status, model, duration_ms, error_message, created_at")
      .eq("feature", "sk_extraction")
      .neq("status", "success")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="AI Document Processing"
        title="Pemrosesan dokumen"
        description="Riwayat setiap proses ekstraksi. Proses berjalan per bagian halaman sehingga dapat dijeda dan dilanjutkan dari halaman dokumen."
        actions={<Button asChild variant="secondary"><Link href="/admin/ai">Konfigurasi AI</Link></Button>}
      />
      <Alert tone={ai.configured ? (ai.isDemo ? "warning" : "info") : "warning"} title={ai.configured ? `Penyedia: ${ai.provider} · ${ai.model}` : "AI belum dikonfigurasi"}>
        {ai.message ?? "Kunci API tersimpan di server dan tidak pernah dikirim ke browser."}
      </Alert>

      {jobs && jobs.length > 0 ? (
        <Table caption="Riwayat proses ekstraksi">
          <THead>
            <TR>
              <TH>Dokumen</TH>
              <TH>Status</TH>
              <TH>Kemajuan</TH>
              <TH>Baris terdeteksi</TH>
              <TH>Metode / model</TH>
              <TH>Waktu</TH>
            </TR>
          </THead>
          <TBody>
            {jobs.map((j) => {
              const doc = j.accreditation_documents as unknown as { internal_number: string; title: string | null; decree_number: string | null } | null;
              return (
                <TR key={j.id}>
                  <TD className="min-w-52">
                    <Link href={`/admin/documents/${j.document_id}`} className="font-medium text-navy-900 wrap-anywhere hover:underline">{doc?.decree_number ?? doc?.title ?? doc?.internal_number}</Link>
                    <p className="text-xs text-ink-muted">{doc?.internal_number}</p>
                    {j.error_message ? <p className="mt-1 text-xs text-danger-700">{j.error_message}</p> : null}
                  </TD>
                  <TD>
                    <span className="flex items-center gap-1"><JobStatusBadge status={j.status} />{j.is_demo ? <DemoBadge /> : null}</span>
                  </TD>
                  <TD className="min-w-40">
                    <Progress value={j.chunks_total ? (j.chunks_done / j.chunks_total) * 100 : 0} label={`${j.chunks_done}/${j.chunks_total} bagian`} />
                  </TD>
                  <TD className="tabular">{formatNumber(j.journals_detected)}</TD>
                  <TD className="text-xs">{j.method ?? "—"}<br /><span className="text-ink-muted">{j.ai_model ?? "—"}</span></TD>
                  <TD className="whitespace-nowrap text-xs text-ink-muted">
                    {formatDateTime(j.created_at)}
                    {j.finished_at ? <><br />selesai {formatDateTime(j.finished_at)}</> : null}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      ) : (
        <EmptyState icon={Cpu} title="Belum ada proses" description="Proses ekstraksi muncul setelah Anda menjalankan pemrosesan pada dokumen SK." action={<Button asChild><Link href="/admin/documents">Buka dokumen SK</Link></Button>} />
      )}

      {logs && logs.length > 0 ? (
        <section aria-labelledby="galat" className="rounded-lg border border-line bg-white p-5">
          <h2 id="galat" className="text-lg font-semibold">Panggilan AI bermasalah terakhir</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {logs.map((l) => (
              <li key={l.id} className="py-2">
                <span className="font-medium">{l.status}</span> · {formatDateTime(l.created_at)} · {l.model ?? "—"}
                {l.error_message ? <p className="text-xs text-ink-muted">{l.error_message}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
