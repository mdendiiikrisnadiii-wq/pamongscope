"use server";

import { revalidatePath } from "next/cache";

import { getAIStatus } from "@/lib/ai";
import { type ActionResult, fail, ok, toActionError, zodFieldErrors } from "@/lib/action-result";
import { assertUser } from "@/lib/auth/dal";
import { PdfReadError, extractDocxText, extractPdfPages } from "@/lib/pdf/extract";
import { looksLikeDocx, looksLikePdf, megabytes } from "@/lib/pdf/validate";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import { type MatcherInput, matcherInputSchema, parseKeywords } from "@/lib/validation/matcher";

const BUCKET = "article-uploads";
const MAX_STORED_TEXT = 120_000;

/** Extract text from the user's upload, then delete the file: only the text is kept, in the user's own row. */
async function readUpload(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, path: string, maxMb: number): Promise<string> {
  if (!path.startsWith(`${userId}/`)) throw new PdfReadError("Berkas tidak valid.");
  try {
    const { data, error } = await supabase.storage.from(BUCKET).download(path);
    if (error || !data) throw new PdfReadError("Berkas tidak dapat dibaca dari penyimpanan.");
    const bytes = new Uint8Array(await data.arrayBuffer());
    if (bytes.byteLength > megabytes(maxMb)) throw new PdfReadError(`Ukuran berkas melebihi ${maxMb} MB.`);
    let text: string;
    if (path.endsWith(".pdf")) {
      if (!looksLikePdf(bytes)) throw new PdfReadError("Berkas bukan PDF yang valid.");
      const { pages } = await extractPdfPages(bytes);
      text = pages.map((p) => p.text).join("\n\n");
    } else {
      if (!looksLikeDocx(bytes)) throw new PdfReadError("Berkas bukan dokumen Word (.docx) yang valid.");
      text = await extractDocxText(bytes);
    }
    text = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    if (text.length < 300) {
      throw new PdfReadError(
        "Teks naskah hampir tidak terbaca (kemungkinan PDF hasil pindai). Salin judul dan abstrak ke formulir secara manual.",
      );
    }
    return text.slice(0, MAX_STORED_TEXT);
  } finally {
    await supabase.storage.from(BUCKET).remove([path]);
  }
}

export async function createAnalysis(input: MatcherInput): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await assertUser();
    const status = getAIStatus();
    if (!status.configured) return fail(status.message ?? "Layanan AI belum dikonfigurasi.");
    const parsed = matcherInputSchema.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali isian formulir.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    const supabase = await createClient();

    const { data: limits } = await supabase.from("application_settings").select("value").eq("key", "upload_limits").maybeSingle();
    const maxMb = Number((limits?.value as { article_max_mb?: number } | null)?.article_max_mb) || 10;

    let extracted: string | null = null;
    if (v.filePath) {
      try {
        extracted = await readUpload(supabase, user.id, v.filePath, maxMb);
      } catch (e) {
        if (e instanceof PdfReadError) return fail(e.message, { file: e.message });
        throw e;
      }
    }

    let categoryIds: string[] = [];
    let field = v.fieldOfStudy || null;
    if (v.preferences.categoryId && !isUuid(v.preferences.categoryId)) return fail("Bidang ilmu tidak valid.");
    if (v.categoryId) {
      if (!isUuid(v.categoryId)) return fail("Bidang ilmu tidak valid.");
      const { data: cat } = await supabase.from("journal_categories").select("id, name").eq("id", v.categoryId).maybeSingle();
      if (cat) {
        categoryIds = [cat.id];
        field = field ?? cat.name;
      }
    }

    const { data, error } = await supabase
      .from("article_analyses")
      .insert({
        user_id: user.id,
        title: v.title,
        abstract: v.abstract || null,
        keywords: parseKeywords(v.keywords),
        field_of_study: field,
        category_ids: categoryIds,
        preferences: v.preferences,
        source_type: v.filePath ? (v.filePath.endsWith(".pdf") ? "pdf" : "docx") : "manual",
        source_filename: v.filePath ? v.fileName.slice(0, 255) : null,
        extracted_text: extracted,
        status: "analyzing",
      })
      .select("id")
      .single();
    if (error) throw error;
    revalidatePath("/app/analyses");
    return ok({ id: data.id });
  } catch (error) {
    return toActionError(error);
  }
}

export async function discardArticleUpload(path: string): Promise<void> {
  const user = await assertUser();
  if (!path.startsWith(`${user.id}/`)) return;
  const supabase = await createClient();
  await supabase.storage.from(BUCKET).remove([path]);
}

/** Let the user complete an insufficient abstract and run the analysis again. */
export async function updateAnalysisInput(id: string, abstract: string, keywords: string): Promise<ActionResult> {
  try {
    const user = await assertUser();
    if (!isUuid(id)) return fail("Analisis tidak valid.");
    const clean = abstract.trim();
    if (clean.split(/\s+/).filter(Boolean).length < 30) return fail("Abstrak minimal sekitar 30 kata.", { abstract: "Terlalu pendek." });
    if (clean.length > 10000) return fail("Abstrak maksimal 10.000 karakter.");
    const supabase = await createClient();
    const { error } = await supabase
      .from("article_analyses")
      .update({ abstract: clean, keywords: parseKeywords(keywords), status: "analyzing", analysis: null, completeness: null, missing_information: [], error_message: null })
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) throw error;
    await supabase.from("journal_recommendations").delete().eq("analysis_id", id);
    revalidatePath(`/app/matcher/${id}`);
    return ok(undefined, "Data diperbarui. Analisis dijalankan ulang.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function retryAnalysis(id: string): Promise<ActionResult> {
  try {
    const user = await assertUser();
    if (!isUuid(id)) return fail("Analisis tidak valid.");
    const supabase = await createClient();
    const { data: a } = await supabase.from("article_analyses").select("analysis").eq("id", id).eq("user_id", user.id).maybeSingle();
    if (!a) return fail("Analisis tidak ditemukan.");
    const { error } = await supabase
      .from("article_analyses")
      .update({ status: a.analysis ? "matching" : "analyzing", error_message: null })
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) throw error;
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteAnalysis(id: string): Promise<ActionResult> {
  try {
    const user = await assertUser();
    if (!isUuid(id)) return fail("Analisis tidak valid.");
    const supabase = await createClient();
    const { error } = await supabase.from("article_analyses").delete().eq("id", id).eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/app/analyses");
    revalidatePath("/app");
    return ok(undefined, "Analisis dan teks naskahnya dihapus permanen.");
  } catch (error) {
    return toActionError(error);
  }
}
