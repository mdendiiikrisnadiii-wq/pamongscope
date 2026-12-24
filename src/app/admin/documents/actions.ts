"use server";

import { revalidatePath } from "next/cache";

import { AIError } from "@/lib/ai";
import { type ActionResult, fail, ok, toActionError, zodFieldErrors } from "@/lib/action-result";
import { assertAdmin } from "@/lib/auth/dal";
import { INFORMATIONAL_FLAGS, hasBlockingFlag } from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import { countPdfPages, PdfReadError } from "@/lib/pdf/extract";
import { looksLikePdf, megabytes, safeFileName, sha256Hex } from "@/lib/pdf/validate";
import { PipelineError, SK_BUCKET, cancelExtraction, startExtraction } from "@/lib/sk/pipeline";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import {
  type DocumentMetaInput,
  type RecordEditInput,
  type RegisterDocumentInput,
  documentMetaSchema,
  recordEditSchema,
  registerDocumentSchema,
  reviewDecisionSchema,
} from "@/lib/validation/sk";

function revalidateDocument(documentId?: string) {
  revalidatePath("/admin/documents");
  revalidatePath("/admin/processing");
  revalidatePath("/admin/review");
  revalidatePath("/admin");
  if (documentId) {
    revalidatePath(`/admin/documents/${documentId}`);
    revalidatePath(`/admin/documents/${documentId}/review`);
  }
}

function pipelineError(error: unknown): ActionResult<never> {
  if (error instanceof PipelineError || error instanceof PdfReadError || error instanceof AIError) return fail(error.message);
  return toActionError(error);
}

// ---------------------------------------------------------------------------
// Upload registration (the browser already put the file in private storage)
// ---------------------------------------------------------------------------

export async function registerSkDocument(input: RegisterDocumentInput): Promise<ActionResult<{ id: string }>> {
  let uploadedPath: string | null = null;
  const supabase = await createClient();
  try {
    const user = await assertAdmin();
    const parsed = registerDocumentSchema.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali isian formulir.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    uploadedPath = v.storagePath;

    const { data: limits } = await supabase.from("application_settings").select("value").eq("key", "upload_limits").maybeSingle();
    const maxMb = Number((limits?.value as { sk_max_mb?: number } | null)?.sk_max_mb ?? 50);

    const { data: blob, error: dlError } = await supabase.storage.from(SK_BUCKET).download(v.storagePath);
    if (dlError || !blob) return fail("Berkas belum terunggah atau tidak dapat dibaca. Unggah ulang berkas.");
    const bytes = new Uint8Array(await blob.arrayBuffer());

    if (bytes.byteLength === 0) throw new PipelineError("Berkas kosong.");
    if (bytes.byteLength > megabytes(maxMb)) throw new PipelineError(`Ukuran berkas melebihi batas ${maxMb} MB.`);
    if (!looksLikePdf(bytes)) throw new PipelineError("Berkas bukan PDF yang valid.");
    const pageCount = await countPdfPages(bytes);
    if (pageCount === 0) throw new PipelineError("PDF tidak memiliki halaman.");
    const sha256 = await sha256Hex(bytes);

    const { data: duplicate } = await supabase
      .from("accreditation_documents")
      .select("internal_number, title")
      .eq("sha256", sha256)
      .limit(1)
      .maybeSingle();
    if (duplicate) {
      throw new PipelineError(`Berkas yang sama sudah terdaftar sebagai ${duplicate.internal_number} (${duplicate.title ?? "tanpa judul"}).`);
    }

    if (v.relatedDocumentId) {
      const { data: related } = await supabase.from("accreditation_documents").select("id").eq("id", v.relatedDocumentId).maybeSingle();
      if (!related) return fail("Dokumen terkait tidak ditemukan.", { relatedDocumentId: "Dokumen terkait tidak ditemukan." });
    }

    const { data: doc, error } = await supabase
      .from("accreditation_documents")
      .insert({
        title: v.title,
        notes: v.notes ?? null,
        document_type: v.documentType,
        related_document_id: v.relatedDocumentId ?? null,
        relation_type: v.relationType ?? null,
        storage_path: v.storagePath,
        file_name: safeFileName(v.fileName),
        file_size: bytes.byteLength,
        mime_type: "application/pdf",
        sha256,
        page_count: pageCount,
        status: "uploaded",
        uploaded_by: user.id,
      })
      .select("id")
      .single();
    if (error) throw error;

    uploadedPath = null; // registered: keep the file
    revalidateDocument(doc.id);
    return ok({ id: doc.id }, "Dokumen SK berhasil diunggah dan disimpan secara privat.");
  } catch (error) {
    return pipelineError(error);
  } finally {
    if (uploadedPath) {
      // Unregistered upload: remove it so private storage holds no orphan files.
      await supabase.storage.from(SK_BUCKET).remove([uploadedPath]).catch(() => undefined);
    }
  }
}

/** Removes an uploaded object that was never registered (e.g. the user cancelled). */
export async function discardUnregisteredUpload(storagePath: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!/^sk\/\d{4}\/[0-9a-f-]{36}\.pdf$/.test(storagePath)) return fail("Lokasi berkas tidak valid.");
    const supabase = await createClient();
    const { data: registered } = await supabase.from("accreditation_documents").select("id").eq("storage_path", storagePath).maybeSingle();
    if (registered) return fail("Berkas sudah terdaftar dan tidak dapat dihapus.");
    await supabase.storage.from(SK_BUCKET).remove([storagePath]);
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Document metadata
// ---------------------------------------------------------------------------

export async function updateDocumentMeta(input: DocumentMetaInput): Promise<ActionResult> {
  try {
    await assertAdmin();
    const parsed = documentMetaSchema.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali isian formulir.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    if (v.relatedDocumentId === v.documentId) {
      return fail("Dokumen tidak dapat dihubungkan dengan dirinya sendiri.", { relatedDocumentId: "Pilih dokumen lain." });
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("accreditation_documents")
      .update({
        title: v.title,
        decree_number: v.decreeNumber ?? null,
        decree_date: v.decreeDate ?? null,
        issuing_authority: v.issuingAuthority ?? null,
        legal_basis: v.legalBasis ?? null,
        decree_subject: v.decreeSubject ?? null,
        period_label: v.periodLabel ?? null,
        notes: v.notes ?? null,
        document_type: v.documentType,
        related_document_id: v.relatedDocumentId ?? null,
        relation_type: v.relationType ?? null,
      })
      .eq("id", v.documentId);
    if (error) throw error;
    revalidateDocument(v.documentId);
    return ok(undefined, "Metadata dokumen disimpan.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function rejectDocument(documentId: string, reason: string): Promise<ActionResult> {
  try {
    const user = await assertAdmin();
    if (!isUuid(documentId)) return fail("Dokumen tidak valid.");
    const trimmed = reason.trim();
    if (trimmed.length < 5) return fail("Tuliskan alasan penolakan (minimal 5 karakter).");
    const supabase = await createClient();
    const { count } = await supabase
      .from("accreditation_extraction_records")
      .select("id", { count: "exact", head: true })
      .eq("document_id", documentId)
      .eq("review_status", "applied");
    if ((count ?? 0) > 0) return fail("Dokumen yang datanya sudah diterapkan tidak dapat ditolak.");

    const { error } = await supabase
      .from("accreditation_documents")
      .update({ status: "rejected", rejected_reason: trimmed.slice(0, 1000) })
      .eq("id", documentId)
      .neq("status", "published");
    if (error) throw error;
    await supabase
      .from("accreditation_extraction_records")
      .update({ review_status: "rejected", reviewer_note: `Dokumen ditolak: ${trimmed.slice(0, 200)}`, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
      .eq("document_id", documentId)
      .neq("review_status", "applied");
    revalidateDocument(documentId);
    return ok(undefined, "Dokumen ditolak. Berkas dan riwayatnya tetap tersimpan.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function archiveDocument(documentId: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isUuid(documentId)) return fail("Dokumen tidak valid.");
    const supabase = await createClient();
    const { data: doc } = await supabase.from("accreditation_documents").select("status").eq("id", documentId).maybeSingle();
    if (!doc) return fail("Dokumen tidak ditemukan.");
    if (!["uploaded", "rejected"].includes(doc.status)) {
      return fail("Hanya dokumen yang belum diproses atau sudah ditolak yang dapat diarsipkan. Dokumen terbit tetap menjadi sumber riwayat akreditasi.");
    }
    const { error } = await supabase.from("accreditation_documents").update({ status: "archived" }).eq("id", documentId);
    if (error) throw error;
    revalidateDocument(documentId);
    return ok(undefined, "Dokumen diarsipkan.");
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// AI processing
// ---------------------------------------------------------------------------

export async function startProcessing(
  documentId: string,
): Promise<ActionResult<{ jobId: string; chunks: number; scanned: number; totalPages: number; parserRows: number; aiChunks: number }>> {
  try {
    const user = await assertAdmin();
    if (!isUuid(documentId)) return fail("Dokumen tidak valid.");
    const supabase = await createClient();
    const res = await startExtraction(supabase, user.id, documentId);
    revalidateDocument(documentId);
    const parts = [`Teks ${formatNumber(res.totalPages)} halaman terbaca.`];
    if (res.parserRows > 0) parts.push(`Tabel lampiran dibaca langsung dari teks PDF: ${formatNumber(res.parserRows)} baris.`);
    if (res.aiChunks > 0) parts.push(`AI memproses ${res.aiChunks} bagian halaman${res.scanned ? ` (${res.scanned} halaman hasil pindai)` : ""}.`);
    else parts.push("Hasil siap diperiksa.");
    return ok(res, parts.join(" "));
  } catch (error) {
    return pipelineError(error);
  }
}

export async function cancelProcessing(jobId: string, documentId: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isUuid(jobId)) return fail("Proses tidak valid.");
    const supabase = await createClient();
    await cancelExtraction(supabase, jobId);
    revalidateDocument(documentId);
    return ok(undefined, "Pemrosesan dihentikan. Hasil yang sudah ada tetap dapat diperiksa.");
  } catch (error) {
    return pipelineError(error);
  }
}

export async function retryFailedChunks(jobId: string, documentId: string): Promise<ActionResult<{ count: number }>> {
  try {
    await assertAdmin();
    if (!isUuid(jobId)) return fail("Proses tidak valid.");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("retry_failed_extraction", { p_job_id: jobId });
    if (error) throw error;
    revalidateDocument(documentId);
    return ok({ count: Number(data ?? 0) }, `${data ?? 0} bagian halaman dijadwalkan ulang.`);
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Review decisions
// ---------------------------------------------------------------------------

export async function reviewRecords(input: {
  documentId: string;
  recordIds: string[];
  decision: "approved" | "rejected" | "needs_correction" | "pending";
  note?: string | null;
}): Promise<ActionResult<{ updated: number; skipped: number }>> {
  try {
    const user = await assertAdmin();
    const parsed = reviewDecisionSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Permintaan tidak valid.");
    const v = parsed.data;
    if (v.decision === "needs_correction" && !v.note) return fail("Tuliskan catatan perbaikan agar operator tahu apa yang harus diperbaiki.");

    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from("accreditation_extraction_records")
      .select("id, flags, review_status")
      .eq("document_id", v.documentId)
      .in("id", v.recordIds);
    if (error) throw error;

    const eligible = (rows ?? []).filter((r) => r.review_status !== "applied");
    const allowed = v.decision === "approved" ? eligible.filter((r) => !hasBlockingFlag(r.flags)) : eligible;
    const skipped = v.recordIds.length - allowed.length;
    if (allowed.length === 0) {
      return fail(
        v.decision === "approved"
          ? "Tidak ada baris yang dapat disetujui. Baris dengan tanda wajib-perbaiki harus diedit terlebih dahulu."
          : "Tidak ada baris yang dapat diubah.",
      );
    }

    const { error: updError } = await supabase
      .from("accreditation_extraction_records")
      .update({
        review_status: v.decision,
        reviewer_note: v.note ?? null,
        reviewed_by: v.decision === "pending" ? null : user.id,
        reviewed_at: v.decision === "pending" ? null : new Date().toISOString(),
      })
      .in("id", allowed.map((r) => r.id));
    if (updError) throw updError;

    revalidateDocument(v.documentId);
    const label = { approved: "disetujui", rejected: "ditolak", needs_correction: "dikembalikan untuk perbaikan", pending: "dikembalikan ke antrean" }[v.decision];
    return ok(
      { updated: allowed.length, skipped },
      `${formatNumber(allowed.length)} baris ${label}${skipped ? `; ${formatNumber(skipped)} baris dilewati (perlu diperbaiki atau sudah diterapkan)` : ""}.`,
    );
  } catch (error) {
    return toActionError(error);
  }
}

/** "Approve all valid": every pending row whose flags are informational only. */
export async function approveAllClean(documentId: string): Promise<ActionResult<{ updated: number }>> {
  try {
    await assertAdmin();
    if (!isUuid(documentId)) return fail("Dokumen tidak valid.");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("approve_clean_extraction_records", {
      p_document_id: documentId,
      p_informational_flags: INFORMATIONAL_FLAGS,
    });
    if (error) throw error;
    const updated = Number(data ?? 0);
    if (updated === 0) return fail("Tidak ada baris tanpa tanda peringatan. Periksa baris satu per satu.");
    revalidateDocument(documentId);
    return ok({ updated }, `${formatNumber(updated)} baris valid disetujui. Baris bertanda tetap menunggu pemeriksaan manual.`);
  } catch (error) {
    return toActionError(error);
  }
}

const ORIGINAL_KEYS = [
  "journal_name", "print_issn", "online_issn", "publisher", "rank", "volume", "issue", "start_year",
  "end_volume", "end_issue", "end_year", "effective_start", "effective_end", "source_page", "accreditation_note",
] as const;

export async function updateRecord(input: RecordEditInput): Promise<ActionResult<{ flags: string[]; approved: boolean }>> {
  try {
    const user = await assertAdmin();
    const parsed = recordEditSchema.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali isian baris.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    const supabase = await createClient();

    const { data: current, error } = await supabase
      .from("accreditation_extraction_records")
      .select("*")
      .eq("id", v.recordId)
      .single();
    if (error) throw error;
    if (current.review_status === "applied") return fail("Baris yang sudah diterapkan tidak dapat diubah. Perbaiki melalui manajemen akreditasi.");

    const original: Json =
      current.original_values ??
      (Object.fromEntries(ORIGINAL_KEYS.map((k) => [k, (current as Record<string, unknown>)[k] ?? null])) as Json);

    const { error: updError } = await supabase
      .from("accreditation_extraction_records")
      .update({
        journal_name: v.journalName,
        print_issn: v.printIssn ?? null,
        online_issn: v.onlineIssn ?? null,
        publisher: v.publisher ?? null,
        rank: v.rank,
        volume: v.volume ?? null,
        issue: v.issue ?? null,
        start_year: v.startYear ?? null,
        end_volume: v.endVolume ?? null,
        end_issue: v.endIssue ?? null,
        end_year: v.endYear ?? null,
        effective_start: v.effectiveStart ?? null,
        effective_end: v.effectiveEnd ?? null,
        accreditation_note: v.accreditationNote ?? null,
        source_page: v.sourcePage ?? current.source_page,
        name_resolution: v.nameResolution,
        supersede_previous: v.supersedePrevious,
        is_edited: true,
        original_values: original,
        review_status: "pending",
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", v.recordId);
    if (updError) throw updError;

    // Only this row and rows sharing its old or new ISSN can change flags.
    const { error: refreshError } = await supabase.rpc("refresh_extraction_flags", {
      p_document_id: current.document_id,
      p_record_ids: [v.recordId],
      p_issns: [current.print_issn, current.online_issn].filter((x): x is string => Boolean(x)),
    });
    if (refreshError) throw refreshError;
    const { data: refreshed } = await supabase
      .from("accreditation_extraction_records")
      .select("flags")
      .eq("id", v.recordId)
      .single();
    const flags = refreshed?.flags ?? [];

    let approved = false;
    if (v.approve) {
      if (hasBlockingFlag(flags)) {
        revalidateDocument(current.document_id);
        return ok({ flags, approved: false }, "Perubahan disimpan, tetapi baris belum dapat disetujui karena masih ada tanda wajib-perbaiki.");
      }
      await supabase
        .from("accreditation_extraction_records")
        .update({ review_status: "approved", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
        .eq("id", v.recordId);
      approved = true;
    }
    revalidateDocument(current.document_id);
    return ok({ flags, approved }, approved ? "Perubahan disimpan dan baris disetujui." : "Perubahan disimpan.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function setManualMatch(recordId: string, journalId: string | null): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isUuid(recordId) || (journalId !== null && !isUuid(journalId))) return fail("Data tidak valid.");
    const supabase = await createClient();
    const { data: rec, error } = await supabase
      .from("accreditation_extraction_records")
      .select("document_id, review_status")
      .eq("id", recordId)
      .single();
    if (error) throw error;
    if (rec.review_status === "applied") return fail("Baris yang sudah diterapkan tidak dapat diubah.");
    if (journalId) {
      const { data: journal } = await supabase.from("journals").select("id, status").eq("id", journalId).maybeSingle();
      if (!journal || journal.status === "merged") return fail("Jurnal tujuan tidak ditemukan atau sudah digabung.");
    }
    const { error: updError } = await supabase
      .from("accreditation_extraction_records")
      .update({ matched_journal_id: journalId, match_method: journalId ? "manual" : null, review_status: "pending" })
      .eq("id", recordId);
    if (updError) throw updError;
    const { error: refreshError } = await supabase.rpc("refresh_extraction_flags", {
      p_document_id: rec.document_id,
      p_record_ids: [recordId],
    });
    if (refreshError) throw refreshError;
    revalidateDocument(rec.document_id);
    return ok(undefined, journalId ? "Baris dihubungkan ke jurnal terpilih." : "Pencocokan manual dihapus.");
  } catch (error) {
    return toActionError(error);
  }
}

export interface PublishReport {
  run_at: string;
  detected: number;
  verified: number;
  applied_total: number;
  needs_correction: number;
  rejected: number;
  pending: number;
  duplicates: number;
  applied_this_run: number;
  failed_this_run: number;
  journals_created: number;
  accreditations_created: number;
  history_updated: number;
  superseded: number;
}

/** Writes every approved row to the official tables in one transaction. */
export async function applyApprovedRecords(documentId: string): Promise<ActionResult<PublishReport>> {
  try {
    await assertAdmin();
    if (!isUuid(documentId)) return fail("Dokumen tidak valid.");
    const supabase = await createClient();
    const { data: doc } = await supabase
      .from("accreditation_documents")
      .select("decree_number, decree_date")
      .eq("id", documentId)
      .maybeSingle();
    if (!doc) return fail("Dokumen tidak ditemukan.");
    if (!doc.decree_number || !doc.decree_date) {
      return fail("Lengkapi nomor dan tanggal SK pada metadata dokumen sebelum menerapkan data.");
    }
    const { count } = await supabase
      .from("accreditation_extraction_records")
      .select("id", { count: "exact", head: true })
      .eq("document_id", documentId)
      .eq("review_status", "approved")
      .is("applied_at", null);
    if ((count ?? 0) === 0) return fail("Belum ada baris yang disetujui untuk diterapkan.");

    const { data, error } = await supabase.rpc("apply_extraction_records", { p_document_id: documentId });
    if (error) throw error;
    revalidateDocument(documentId);
    revalidatePath("/app/journals");
    revalidatePath("/app/accreditation");
    const report = data as unknown as PublishReport;
    return ok(report, `${report.applied_this_run} data akreditasi diterapkan ke database resmi.`);
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Review helpers (read-only)
// ---------------------------------------------------------------------------

export async function getPageText(documentId: string, page: number): Promise<ActionResult<{ text: string; needsOcr: boolean }>> {
  try {
    await assertAdmin();
    if (!isUuid(documentId) || !Number.isInteger(page) || page < 1) return fail("Halaman tidak valid.");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("accreditation_document_pages")
      .select("text_content, needs_ocr")
      .eq("document_id", documentId)
      .eq("page_number", page)
      .maybeSingle();
    if (error) throw error;
    if (!data) return fail("Teks halaman belum tersedia.");
    return ok({ text: data.text_content, needsOcr: data.needs_ocr });
  } catch (error) {
    return toActionError(error);
  }
}

export async function searchJournalsForMatch(
  q: string,
): Promise<ActionResult<{ id: string; name: string; print_issn: string | null; online_issn: string | null; publisher: string | null; status: string }[]>> {
  try {
    await assertAdmin();
    const term = q.trim().slice(0, 100);
    if (term.length < 2) return ok([]);
    const supabase = await createClient();
    const safe = term.replace(/[%,()]/g, " ");
    const { data, error } = await supabase
      .from("journals")
      .select("id, name, print_issn, online_issn, publisher, status")
      .neq("status", "merged")
      .or(`name.ilike.%${safe}%,print_issn.ilike.%${safe}%,online_issn.ilike.%${safe}%`)
      .order("name")
      .limit(10);
    if (error) throw error;
    return ok(data ?? []);
  } catch (error) {
    return toActionError(error);
  }
}
