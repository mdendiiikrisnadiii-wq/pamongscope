import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocumentStatusBadge } from "@/components/admin/status-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

import { ReviewTable, type ReviewRecord } from "./review-table";

export const metadata: Metadata = { title: "Extraction Review" };

// Server actions on this page process whole decrees (thousands of rows).
export const maxDuration = 300;

const RECORD_BATCH = 1000;

export default async function ReviewPage({ params }: PageProps<"/admin/documents/[id]/review">) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();

  const { data: doc } = await supabase
    .from("accreditation_documents")
    .select("id, internal_number, title, file_name, status, decree_number, decree_date, page_count")
    .eq("id", id)
    .maybeSingle();
  if (!doc) notFound();

  const columns =
    "id, chunk_index, row_number, journal_name, print_issn, online_issn, publisher, rank, previous_rank, extraction_source, volume, issue, start_year, end_volume, end_issue, end_year, effective_start, effective_end, accreditation_type, accreditation_note, source_page, evidence_text, confidence, field_confidence, flags, matched_journal_id, match_method, comparison, name_resolution, supersede_previous, review_status, reviewer_note, is_edited, original_values, applied_journal_id";

  // The API returns at most 1,000 rows per request; decrees can list thousands.
  async function loadRecords() {
    const all: unknown[] = [];
    for (let from = 0; from < 20_000; from += RECORD_BATCH) {
      const { data, error } = await supabase
        .from("accreditation_extraction_records")
        .select(columns)
        .eq("document_id", id)
        .order("source_page", { ascending: true, nullsFirst: false })
        .order("insert_seq")
        .range(from, from + RECORD_BATCH - 1);
      if (error) return { data: null, error };
      all.push(...(data ?? []));
      if ((data ?? []).length < RECORD_BATCH) break;
    }
    return { data: all, error: null };
  }

  const [{ data: records, error }, { data: job }] = await Promise.all([
    loadRecords(),
    supabase
      .from("accreditation_extraction_jobs")
      .select("status, is_demo")
      .eq("document_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Extraction Review"
        title={doc.title ?? doc.file_name}
        breadcrumbs={[
          { href: "/admin/documents", label: "Dokumen SK" },
          { href: `/admin/documents/${doc.id}`, label: doc.internal_number },
        ]}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <DocumentStatusBadge status={doc.status} />
            <span>
              Setiap baris berasal dari pembaca tabel (salinan teks PDF) atau dari AI. Bandingkan dengan bukti teks dan pratinjau PDF, perbaiki bila perlu, lalu setujui. Hanya baris yang disetujui yang dapat diterapkan.
            </span>
          </span>
        }
      />
      {error ? <Alert tone="danger" title="Data gagal dimuat">{error.message}</Alert> : null}
      {job && ["queued", "extracting_text", "analyzing"].includes(job.status) ? (
        <Alert tone="warning" title="Pemrosesan masih berjalan" className="mb-4">
          Baris baru masih dapat bertambah. Anda tetap dapat memeriksa baris yang sudah ada.
        </Alert>
      ) : null}
      {!doc.decree_number || !doc.decree_date ? (
        <Alert tone="warning" title="Metadata SK belum lengkap" className="mb-4">
          Nomor dan tanggal SK harus diisi pada halaman dokumen sebelum data dapat diterapkan.
        </Alert>
      ) : null}
      <ReviewTable
        documentId={doc.id}
        documentReady={Boolean(doc.decree_number && doc.decree_date) && !["rejected", "archived"].includes(doc.status)}
        isDemo={Boolean(job?.is_demo)}
        pageCount={doc.page_count ?? null}
        records={(records ?? []) as unknown as ReviewRecord[]}
      />
    </div>
  );
}
