import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { AIError, assertAIRateLimit, getAIStatus, runAI } from "@/lib/ai";
import type { SkChunkInput } from "@/lib/ai/types";
import { PdfReadError, extractPdfPages, slicePdfToBase64 } from "@/lib/pdf/extract";
import type { Database, Json } from "@/lib/supabase/database.types";

import { type ChunkPlanEntry, planChunks, planMethod, planParserRanges } from "./chunking";
import { cleanDocumentMeta, pageNoteWarnings, parserMetaToDocumentMeta, parserRowsToRecords, toExtractionRecords } from "./records";
import { parseAccreditationTable } from "./table-parser";

type Client = SupabaseClient<Database>;

export const SK_BUCKET = "sk-documents";

export class PipelineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PipelineError";
  }
}

async function downloadDocument(supabase: Client, storagePath: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from(SK_BUCKET).download(storagePath);
  if (error || !data) throw new PipelineError("Berkas SK tidak dapat diunduh dari penyimpanan.");
  return new Uint8Array(await data.arrayBuffer());
}

async function pagesPerChunk(supabase: Client): Promise<number> {
  const { data } = await supabase
    .from("application_settings")
    .select("value")
    .eq("key", "extraction_pages_per_chunk")
    .maybeSingle();
  const n = Number(data?.value);
  return Number.isFinite(n) && n >= 1 ? Math.min(10, Math.floor(n)) : 2;
}

const RESTARTABLE = new Set(["uploaded", "extracted", "in_review", "rejected"]);

/** Rows sent to the database per call when storing table-reader results. */
const PARSER_BATCH = 500;

/**
 * Start (or restart) extraction for a document. Every page's text is stored as
 * evidence. Annex tables in the ministry's five-column layout are read
 * directly from the PDF text layer (literal copies, no AI); all other pages,
 * and documents in any other layout, are planned as AI chunks that the browser
 * then drives one by one. Pending records of an earlier run are rejected (kept
 * for audit) so the review table holds one run.
 */
export async function startExtraction(supabase: Client, userId: string, documentId: string) {
  const status = getAIStatus();

  const { data: doc, error: docError } = await supabase
    .from("accreditation_documents")
    .select("id, status, storage_path")
    .eq("id", documentId)
    .maybeSingle();
  if (docError) throw docError;
  if (!doc) throw new PipelineError("Dokumen tidak ditemukan.");
  if (!RESTARTABLE.has(doc.status)) {
    throw new PipelineError(
      doc.status === "processing"
        ? "Dokumen sedang diproses. Lanjutkan pemrosesan yang berjalan."
        : "Dokumen yang sudah diterbitkan atau diarsipkan tidak dapat diproses ulang.",
    );
  }

  const { count: applied } = await supabase
    .from("accreditation_extraction_records")
    .select("id", { count: "exact", head: true })
    .eq("document_id", documentId)
    .eq("review_status", "applied");
  if ((applied ?? 0) > 0) {
    throw new PipelineError("Sebagian data dokumen ini sudah diterapkan ke database. Pemrosesan ulang tidak diizinkan.");
  }

  const { data: job, error: jobError } = await supabase
    .from("accreditation_extraction_jobs")
    .insert({
      document_id: documentId,
      status: "extracting_text",
      created_by: userId,
      started_at: new Date().toISOString(),
      is_demo: false,
    })
    .select("id")
    .single();
  if (jobError) {
    if (jobError.code === "23505") throw new PipelineError("Dokumen ini sudah memiliki proses ekstraksi yang berjalan.");
    throw jobError;
  }

  try {
    const bytes = await downloadDocument(supabase, doc.storage_path);
    const { totalPages, pages } = await extractPdfPages(bytes, { withItems: true });
    if (totalPages === 0) throw new PipelineError("PDF tidak memiliki halaman.");

    const table = parseAccreditationTable(
      pages.map((p) => ({ page_number: p.page_number, items: p.items ?? [] })),
      pages.map((p) => ({ page_number: p.page_number, text: p.text })),
    );
    const tablePages = new Set(table.recognized ? table.table_pages : []);

    if (!table.recognized && !status.configured) {
      throw new PipelineError(
        `${table.reason ?? "Format tabel SK tidak dikenali."} Dokumen ini memerlukan AI, tetapi AI belum dikonfigurasi: ${status.message ?? "periksa AI Configuration."}`,
      );
    }
    // With the table read directly, AI only adds decree metadata from the other
    // pages; a demonstration provider would add nothing real, so it is skipped.
    const useAI = status.configured && !(table.recognized && status.isDemo);

    const { error: pagesError } = await supabase.from("accreditation_document_pages").upsert(
      pages.map((p) => ({
        document_id: documentId,
        page_number: p.page_number,
        text_content: p.text,
        char_count: p.char_count,
        needs_ocr: p.needs_ocr && !tablePages.has(p.page_number),
        extraction_method: tablePages.has(p.page_number) ? "parser" : p.needs_ocr ? "vision" : "text",
      })),
      { onConflict: "document_id,page_number" },
    );
    if (pagesError) throw pagesError;

    const rowsByPage = new Map<number, number>();
    for (const r of table.rows) rowsByPage.set(r.source_page, (rowsByPage.get(r.source_page) ?? 0) + 1);
    const parserPlan = table.recognized ? planParserRanges([...tablePages], rowsByPage, 0) : [];
    const aiPlan = useAI
      ? planChunks(pages.filter((p) => !tablePages.has(p.page_number)), await pagesPerChunk(supabase)).map((c, i) => ({
          ...c,
          index: parserPlan.length + i,
        }))
      : [];
    const plan: ChunkPlanEntry[] = [...parserPlan, ...aiPlan];
    const scanned = pages.filter((p) => p.needs_ocr && !tablePages.has(p.page_number)).length;

    // Earlier unapplied records are superseded by this run (kept, not deleted).
    await supabase
      .from("accreditation_extraction_records")
      .update({ review_status: "rejected", reviewer_note: "Digantikan oleh pemrosesan ulang dokumen." })
      .eq("document_id", documentId)
      .in("review_status", ["pending", "needs_correction", "approved"]);

    const { error: updError } = await supabase
      .from("accreditation_extraction_jobs")
      .update({
        status: "analyzing",
        pages_total: totalPages,
        chunk_plan: plan as unknown as NonNullable<Json>,
        chunks_total: plan.length,
        chunks_done: parserPlan.length,
        method: table.recognized ? "parser" : planMethod(plan),
        ai_provider: aiPlan.length ? status.provider : null,
        ai_model: aiPlan.length ? status.model : null,
      })
      .eq("id", job.id);
    if (updError) throw updError;

    await supabase
      .from("accreditation_documents")
      .update({ status: "processing", page_count: totalPages, scanned_page_count: scanned })
      .eq("id", documentId);

    const warnings = [...table.warnings];
    if (table.recognized) {
      const first = Math.min(...tablePages);
      const last = Math.max(...tablePages);
      warnings.unshift(
        `Tabel lampiran (hal. ${first}–${last}) dibaca langsung dari teks PDF tanpa AI: ${table.rows.length} baris. Setiap nilai adalah salinan teks dokumen.`,
      );
      if (!useAI) warnings.push("Halaman di luar tabel tidak dikirim ke AI; metadata SK diambil dari teks dokumen dan wajib dicek.");
    } else if (table.reason && table.table_pages.length > 0) {
      warnings.unshift(`Pembaca tabel: ${table.reason}`);
    }

    if (table.recognized) {
      const records = parserRowsToRecords(table.rows, table.issn_column, (page) => {
        return parserPlan.find((c) => page >= c.first_page && page <= c.last_page)?.index ?? 0;
      });
      for (let i = 0; i < records.length; i += PARSER_BATCH) {
        const { error } = await supabase.rpc("store_parser_records", {
          p_job_id: job.id,
          p_records: records.slice(i, i + PARSER_BATCH) as unknown as Json,
          p_meta: i === 0 ? ((parserMetaToDocumentMeta(table.meta) ?? null) as Json) : undefined,
          p_warnings: i === 0 ? warnings.slice(0, 30) : [],
        });
        if (error) throw error;
      }
    } else if (warnings.length) {
      await supabase.rpc("store_parser_records", { p_job_id: job.id, p_records: [] as unknown as Json, p_warnings: warnings.slice(0, 30) });
    }

    if (aiPlan.length === 0) {
      const { error } = await supabase.rpc("finalize_extraction_job", { p_job_id: job.id });
      if (error) throw error;
    }

    return {
      jobId: job.id,
      totalPages,
      scanned,
      chunks: plan.length,
      parserRows: table.recognized ? table.rows.length : 0,
      aiChunks: aiPlan.length,
    };
  } catch (error) {
    const message =
      error instanceof PdfReadError || error instanceof PipelineError ? error.message : "Ekstraksi teks PDF gagal.";
    await supabase
      .from("accreditation_extraction_jobs")
      .update({ status: "failed", error_message: message, finished_at: new Date().toISOString() })
      .eq("id", job.id);
    if (!(error instanceof PdfReadError || error instanceof PipelineError)) console.error("[sk-start]", error);
    throw new PipelineError(message);
  }
}

export type StepResult =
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

interface ClaimResponse {
  state: "claimed" | "busy" | "idle" | "inactive";
  position?: number;
  chunk?: ChunkPlanEntry;
  job_status?: string;
}

/** Process exactly one chunk (one AI call). Called repeatedly by the browser. */
export async function processNextChunk(supabase: Client, userId: string, jobId: string): Promise<StepResult> {
  const status = getAIStatus();
  try {
    await assertAIRateLimit(supabase);
  } catch (error) {
    if (error instanceof AIError) return { state: "error", message: error.message, retryable: false, code: error.code };
    throw error;
  }

  const { data: claimData, error: claimError } = await supabase.rpc("claim_extraction_chunk", { p_job_id: jobId });
  if (claimError) throw claimError;
  const claim = claimData as unknown as ClaimResponse;
  if (claim.state !== "claimed" || claim.chunk == null || claim.position == null) {
    return { state: claim.state as "busy" | "idle" | "inactive", jobStatus: claim.job_status };
  }
  const chunk = claim.chunk;
  const position = claim.position;

  const { data: job, error: jobError } = await supabase
    .from("accreditation_extraction_jobs")
    .select("id, document_id, pages_total, chunks_total, accreditation_documents(storage_path)")
    .eq("id", jobId)
    .single();
  if (jobError) throw jobError;
  const storagePath = (job.accreditation_documents as unknown as { storage_path: string } | null)?.storage_path;

  const finish = async (args: {
    outcome: "done" | "failed" | "split" | "retry";
    records?: unknown[];
    meta?: Record<string, unknown> | null;
    error?: string | null;
    warnings?: string[];
    inputTokens?: number;
    outputTokens?: number;
    model?: string | null;
    provider?: string | null;
    isDemo?: boolean;
  }) => {
    const { data, error } = await supabase.rpc("finish_extraction_chunk", {
      p_job_id: jobId,
      p_position: position,
      p_outcome: args.outcome,
      p_records: (args.records ?? []) as Json,
      p_meta: (args.meta ?? null) as Json,
      p_error: args.error ?? undefined,
      p_warnings: args.warnings ?? [],
      p_input_tokens: args.inputTokens ?? 0,
      p_output_tokens: args.outputTokens ?? 0,
      p_provider: args.provider ?? undefined,
      p_model: args.model ?? undefined,
      p_is_demo: args.isDemo ?? false,
    });
    if (error) throw error;
    return data as unknown as {
      state: string;
      rows: number;
      detected: number;
      open: number;
      failed: number;
      chunks_done: number;
      chunks_total: number;
    };
  };

  if (!status.configured) {
    // Give the chunk back; only pages outside a directly-read table need AI.
    await finish({ outcome: "retry", error: status.message ?? "AI belum dikonfigurasi." });
    return { state: "error", message: status.message ?? "AI belum dikonfigurasi.", retryable: false, code: "config_missing" };
  }

  try {
    let input: SkChunkInput;
    const common = {
      totalPages: job.pages_total,
      chunkIndex: position,
      chunksTotal: job.chunks_total,
    };
    if (chunk.mode === "text") {
      // One page on each side tells the model how rows cut at the chunk edges are
      // shared: a text chunk sees the next text page as context and reports a cut
      // row whole, so the chunk starting on that page skips the leading fragment.
      const { data: pages, error } = await supabase
        .from("accreditation_document_pages")
        .select("page_number, text_content, extraction_method")
        .eq("document_id", job.document_id)
        .gte("page_number", chunk.first_page - 1)
        .lte("page_number", chunk.last_page + 1)
        .order("page_number");
      if (error) throw error;
      const rows = pages ?? [];
      const before = rows.find((p) => p.page_number === chunk.first_page - 1);
      const after = rows.find((p) => p.page_number === chunk.last_page + 1);
      input = {
        mode: "text",
        pages: rows
          .filter((p) => p.page_number >= chunk.first_page && p.page_number <= chunk.last_page)
          .map((p) => ({ page_number: p.page_number, text: p.text_content })),
        contextPage: after?.extraction_method === "text" ? { page_number: after.page_number, text: after.text_content } : null,
        previousChunkSawFirstPage: before?.extraction_method === "text",
        ...common,
      };
    } else {
      if (!storagePath) throw new PipelineError("Lokasi berkas SK tidak ditemukan.");
      const bytes = await downloadDocument(supabase, storagePath);
      input = {
        mode: "vision",
        pdfBase64: await slicePdfToBase64(bytes, chunk.first_page, chunk.last_page),
        firstPage: chunk.first_page,
        lastPage: chunk.last_page,
        ...common,
      };
    }

    const res = await runAI({
      supabase,
      userId,
      feature: "sk_extraction",
      referenceId: job.document_id,
      skipRateLimit: true,
      run: (provider) => provider.extractSkChunk(input),
    });

    const records = toExtractionRecords(res.data, chunk);
    const result = await finish({
      outcome: "done",
      records,
      meta: cleanDocumentMeta(res.data.document_meta),
      warnings: pageNoteWarnings(res.data),
      inputTokens: res.usage.inputTokens,
      outputTokens: res.usage.outputTokens,
      model: res.model,
      provider: res.provider,
      isDemo: res.isDemo,
    });
    return {
      state: result.state === "completed" ? "completed" : "continuing",
      rows: result.rows,
      detected: result.detected,
      open: result.open,
      failed: result.failed,
      chunksDone: result.chunks_done,
      chunksTotal: result.chunks_total,
    };
  } catch (error) {
    const pages = `hal. ${chunk.first_page}–${chunk.last_page}`;
    if (error instanceof AIError) {
      // Administrators only: the provider's own reason makes a failure actionable.
      const reason = error.detail ? `${error.message} (${error.detail})` : error.message;
      if (error.code === "truncated" && chunk.last_page > chunk.first_page) {
        const r = await finish({ outcome: "split", error: `${pages}: ${error.message}` });
        return {
          state: "continuing",
          rows: 0,
          detected: r.detected,
          open: r.open,
          failed: r.failed,
          chunksDone: r.chunks_done,
          chunksTotal: r.chunks_total,
        };
      }
      if (error.code === "config_missing" || error.code === "rate_limited") {
        // Not the chunk's fault: give the attempt back and stop the driver.
        await finish({ outcome: "retry", error: `${pages}: ${error.message}` });
        return { state: "error", message: error.message, retryable: false, code: error.code };
      }
      await finish({ outcome: error.retryable ? "retry" : "failed", error: `${pages}: ${reason}` });
      return { state: "error", message: `${pages}: ${reason}`, retryable: error.retryable, code: error.code };
    }
    const message = error instanceof PipelineError || error instanceof PdfReadError ? error.message : "Kesalahan sistem saat memproses halaman.";
    if (!(error instanceof PipelineError || error instanceof PdfReadError)) console.error("[sk-step]", error);
    await finish({ outcome: "retry", error: `${pages}: ${message}` }).catch(() => undefined);
    return { state: "error", message: `${pages}: ${message}`, retryable: true, code: "provider_error" };
  }
}

export async function cancelExtraction(supabase: Client, jobId: string) {
  const { data: job, error } = await supabase
    .from("accreditation_extraction_jobs")
    .select("id, document_id, status")
    .eq("id", jobId)
    .single();
  if (error) throw error;
  if (!["queued", "extracting_text", "analyzing"].includes(job.status)) {
    throw new PipelineError("Proses ini sudah tidak berjalan.");
  }
  const { error: updError } = await supabase
    .from("accreditation_extraction_jobs")
    .update({ status: "cancelled", finished_at: new Date().toISOString() })
    .eq("id", jobId);
  if (updError) throw updError;

  const { count } = await supabase
    .from("accreditation_extraction_records")
    .select("id", { count: "exact", head: true })
    .eq("job_id", jobId);
  await supabase
    .from("accreditation_documents")
    .update({ status: (count ?? 0) > 0 ? "in_review" : "uploaded" })
    .eq("id", job.document_id);
  if ((count ?? 0) > 0) await supabase.rpc("refresh_extraction_flags", { p_document_id: job.document_id });
}
