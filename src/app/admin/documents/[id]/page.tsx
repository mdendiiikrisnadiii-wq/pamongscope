import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardCheck, ExternalLink } from "lucide-react";

import { DocumentStatusBadge } from "@/components/admin/status-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";
import { getAIStatus } from "@/lib/ai";
import { requireAdmin } from "@/lib/auth/dal";
import { DOCUMENT_TYPE_LABEL, RELATION_TYPE_LABEL, REVIEW_STATUS_LABEL } from "@/lib/constants";
import { formatDateTime, formatFileSize, formatNumber } from "@/lib/format";
import type { ChunkPlanEntry } from "@/lib/sk/chunking";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

import type { PublishReport } from "../actions";
import { DocumentActions } from "./document-actions";
import { DocumentMetaForm, type MetaSuggestion } from "./meta-form";
import { ProcessingPanel, type JobView } from "./processing-panel";

const REVIEW_STATUSES = ["pending", "approved", "rejected", "needs_correction", "applied"] as const;

export const metadata: Metadata = { title: "Detail dokumen SK" };

// Server actions on this page process whole decrees (thousands of rows).
export const maxDuration = 300;

export default async function DocumentDetailPage({ params, searchParams }: PageProps<"/admin/documents/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();

  const { data: doc } = await supabase.from("accreditation_documents").select("*").eq("id", id).maybeSingle();
  if (!doc) notFound();

  const [{ data: jobs }, statusCounts, { data: related }, { data: others }, { data: uploader }] = await Promise.all([
    supabase
      .from("accreditation_extraction_jobs")
      .select("*")
      .eq("document_id", id)
      .order("created_at", { ascending: false })
      .limit(1),
    // Counted in the database: fetching the rows would stop at the API's row limit (1,000).
    Promise.all(
      REVIEW_STATUSES.map((status) =>
        supabase
          .from("accreditation_extraction_records")
          .select("id", { count: "exact", head: true })
          .eq("document_id", id)
          .eq("review_status", status),
      ),
    ),
    doc.related_document_id
      ? supabase.from("accreditation_documents").select("id, internal_number, decree_number, title").eq("id", doc.related_document_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("accreditation_documents")
      .select("id, internal_number, decree_number, title")
      .neq("id", id)
      .neq("status", "archived")
      .order("uploaded_at", { ascending: false })
      .limit(200),
    doc.uploaded_by ? supabase.from("profiles").select("full_name").eq("id", doc.uploaded_by).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const job = jobs?.[0] ?? null;
  const plan = (job?.chunk_plan ?? []) as unknown as ChunkPlanEntry[];
  const jobView: JobView | null = job
    ? {
        id: job.id,
        status: job.status,
        method: job.method,
        pagesTotal: job.pages_total,
        chunksTotal: job.chunks_total,
        chunksDone: job.chunks_done,
        journalsDetected: job.journals_detected,
        warnings: job.warnings,
        errorMessage: job.error_message,
        aiModel: job.ai_model,
        isDemo: job.is_demo,
        startedAt: job.started_at,
        finishedAt: job.finished_at,
        failedRanges: plan.filter((c) => c.status === "failed").map((c) => `${c.first_page}–${c.last_page}`),
        inputTokens: job.input_tokens,
        outputTokens: job.output_tokens,
      }
    : null;

  const counts: Record<string, number> = Object.fromEntries(REVIEW_STATUSES.map((status, i) => [status, statusCounts[i].count ?? 0]));
  const totalRecords = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const appliedCount = counts.applied ?? 0;
  const ai = getAIStatus();
  const readOnly = ["published", "archived"].includes(doc.status) || appliedCount > 0;
  const report = doc.publish_report as unknown as PublishReport | null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={doc.internal_number}
        title={doc.title ?? doc.file_name}
        breadcrumbs={[{ href: "/admin/documents", label: "Dokumen SK" }]}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <DocumentStatusBadge status={doc.status} />
            <span>{DOCUMENT_TYPE_LABEL[doc.document_type]}</span>
            {related ? (
              <span>
                · {RELATION_TYPE_LABEL[doc.relation_type ?? ""] ?? "Terkait"}{" "}
                <Link className="underline" href={`/admin/documents/${related.id}`}>{related.decree_number ?? related.internal_number}</Link>
              </span>
            ) : null}
          </span>
        }
        actions={
          <>
            <Button asChild variant="secondary">
              <a href={`/api/documents/${doc.id}/file`} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" /> Buka PDF
              </a>
            </Button>
            {totalRecords > 0 ? (
              <Button asChild>
                <Link href={`/admin/documents/${doc.id}/review`}><ClipboardCheck aria-hidden="true" /> Periksa hasil ekstraksi</Link>
              </Button>
            ) : null}
          </>
        }
      />

      {sp.baru ? (
        <Alert tone="success" title="Dokumen tersimpan">
          Berkas tersimpan secara privat. Langkah berikutnya: jalankan pemrosesan, lalu periksa hasilnya.
        </Alert>
      ) : null}
      {doc.status === "rejected" && doc.rejected_reason ? (
        <Alert tone="danger" title="Dokumen ditolak">{doc.rejected_reason}</Alert>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <div className="space-y-6">
          <ProcessingPanel
            documentId={doc.id}
            documentStatus={doc.status}
            job={jobView}
            aiReady={ai.configured}
            aiMessage={ai.message}
            canStart={["uploaded", "extracted", "in_review", "rejected"].includes(doc.status) && appliedCount === 0}
          />

          {totalRecords > 0 ? (
            <section aria-labelledby="ringkasan-review" className="rounded-lg border border-line bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="ringkasan-review" className="text-xl font-semibold">Status pemeriksaan</h2>
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/admin/documents/${doc.id}/review`}>Buka tabel pemeriksaan</Link>
                </Button>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-5">
                {["pending", "needs_correction", "approved", "applied", "rejected"].map((key) => (
                  <div key={key} className="bg-white p-3">
                    <dt className="text-xs text-ink-muted">{REVIEW_STATUS_LABEL[key]}</dt>
                    <dd className="tabular text-xl font-semibold text-navy-900">{formatNumber(counts[key] ?? 0)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {report ? (
            <section aria-labelledby="laporan" className="rounded-lg border border-success-700/30 bg-success-50 p-5">
              <h2 id="laporan" className="text-xl font-semibold text-navy-900">Laporan penerapan terakhir</h2>
              <p className="text-xs text-ink-muted">{formatDateTime(report.run_at)}</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                {[
                  ["Jurnal terdeteksi", report.detected],
                  ["Berhasil diverifikasi", report.verified],
                  ["Perlu koreksi", report.needs_correction],
                  ["Duplikat", report.duplicates],
                  ["Jurnal baru ditambahkan", report.journals_created],
                  ["Riwayat akreditasi diperbarui", report.history_updated],
                  ["Data akreditasi dibuat", report.accreditations_created],
                  ["Akreditasi lama digantikan", report.superseded],
                  ["Gagal pada penerapan terakhir", report.failed_this_run],
                ].map(([label, value]) => (
                  <div key={label as string}>
                    <dt className="text-ink-muted">{label}</dt>
                    <dd className="tabular font-semibold text-navy-900">{formatNumber(value as number)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>

        <div className="space-y-6">
          <section aria-labelledby="berkas" className="rounded-lg border border-line bg-white p-5 shadow-card">
            <h2 id="berkas" className="text-xl font-semibold">Berkas</h2>
            <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
              <dt className="text-ink-muted">Nama berkas</dt>
              <dd className="break-all">{doc.file_name}</dd>
              <dt className="text-ink-muted">Ukuran</dt>
              <dd>{formatFileSize(doc.file_size)}</dd>
              <dt className="text-ink-muted">Halaman</dt>
              <dd>{doc.page_count ?? "—"}{doc.scanned_page_count ? ` (${doc.scanned_page_count} hasil pindai)` : ""}</dd>
              <dt className="text-ink-muted">SHA-256</dt>
              <dd className="break-all font-mono text-xs">{doc.sha256}</dd>
              <dt className="text-ink-muted">Diunggah</dt>
              <dd>{formatDateTime(doc.uploaded_at)}{uploader?.full_name ? ` oleh ${uploader.full_name}` : ""}</dd>
              {doc.published_at ? (
                <>
                  <dt className="text-ink-muted">Diterbitkan</dt>
                  <dd>{formatDateTime(doc.published_at)}</dd>
                </>
              ) : null}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              <DocumentActions
                documentId={doc.id}
                canReject={!["published", "rejected", "archived"].includes(doc.status) && appliedCount === 0}
                canArchive={["uploaded", "rejected"].includes(doc.status)}
              />
            </div>
          </section>

          <DocumentMetaForm
            documentId={doc.id}
            readOnly={readOnly}
            suggestion={(job?.document_meta ?? null) as MetaSuggestion | null}
            documents={(others ?? []).map((d) => ({ id: d.id, label: `${d.decree_number ?? d.internal_number} — ${d.title ?? "tanpa judul"}` }))}
            initial={{
              title: doc.title ?? doc.file_name,
              decreeNumber: doc.decree_number ?? "",
              decreeDate: doc.decree_date ?? "",
              issuingAuthority: doc.issuing_authority ?? "",
              legalBasis: doc.legal_basis ?? "",
              decreeSubject: doc.decree_subject ?? "",
              periodLabel: doc.period_label ?? "",
              notes: doc.notes ?? "",
              documentType: doc.document_type,
              relatedDocumentId: doc.related_document_id ?? "",
              relationType: doc.relation_type ?? "",
            }}
          />
        </div>
      </div>
    </div>
  );
}
