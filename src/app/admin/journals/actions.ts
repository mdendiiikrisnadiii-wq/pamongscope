"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok, toActionError, zodFieldErrors } from "@/lib/action-result";
import { assertAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import {
  type CategoryInput,
  type JournalFormValues,
  type SourceInput,
  categorySchema,
  journalFormSchema,
  sourceSchema,
  splitList,
} from "@/lib/validation/journal";

function revalidateJournal(id?: string) {
  revalidatePath("/admin/journals");
  revalidatePath("/admin/metadata");
  revalidatePath("/admin/verification");
  revalidatePath("/admin");
  revalidatePath("/app/journals");
  if (id) {
    revalidatePath(`/admin/journals/${id}`);
    revalidatePath(`/app/journals/${id}`);
  }
}

function friendlyJournalError(error: unknown): ActionResult<never> {
  const msg = error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "";
  if (/journals_print_issn|journals_online_issn|ISSN .*sudah/i.test(msg)) {
    return fail("ISSN tersebut sudah dipakai jurnal lain. Periksa kemungkinan duplikasi.", { printIssn: "ISSN sudah terdaftar." });
  }
  return toActionError(error);
}

export async function saveJournal(values: JournalFormValues): Promise<ActionResult<{ id: string }>> {
  try {
    await assertAdmin();
    const parsed = journalFormSchema.safeParse(values);
    if (!parsed.success) return fail("Periksa kembali isian formulir.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    if (v.id && !isUuid(v.id)) return fail("Jurnal tidak valid.");
    const categoryIds = v.categoryIds.filter(isUuid);
    const primary = isUuid(v.primaryCategoryId) ? v.primaryCategoryId : "";

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_save_journal", {
      p: {
        id: v.id || null,
        name: v.name,
        print_issn: v.printIssn,
        online_issn: v.onlineIssn,
        publisher: v.publisher,
        institution: v.institution,
        description: v.description,
        former_names: splitList(v.formerNames.replace(/,/g, "\n")),
        metadata: {
          website_url: v.websiteUrl,
          submission_url: v.submissionUrl,
          author_guidelines_url: v.authorGuidelinesUrl,
          template_url: v.templateUrl,
          logo_url: v.logoUrl,
          editorial_email: v.editorialEmail,
          apc_status: v.apcStatus,
          apc_amount: v.apcStatus === "free" ? "0" : v.apcAmount,
          apc_currency: v.apcCurrency,
          apc_notes: v.apcNotes,
          publication_frequency: v.publicationFrequency,
          issues_per_year: v.issuesPerYear,
          languages: v.languages,
          indexing: v.indexing,
          article_types: v.articleTypes,
          subject_areas: splitList(v.subjectAreas),
          keywords: splitList(v.keywords),
          first_published_year: v.firstPublishedYear,
          metadata_verified: v.metadataVerified,
        },
        scope: v.focusScope
          ? { focus_scope: v.focusScope, language: v.scopeLanguage, source_url: v.scopeSourceUrl, verified: v.scopeVerified }
          : null,
        category_ids: categoryIds,
        primary_category_id: primary,
      },
    });
    if (error) throw error;
    const id = data as string;
    revalidateJournal(id);
    return ok({ id }, v.id ? "Data jurnal diperbarui." : "Jurnal baru ditambahkan.");
  } catch (error) {
    return friendlyJournalError(error);
  }
}

export async function setJournalStatus(journalId: string, status: "active" | "inactive", reason: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isUuid(journalId)) return fail("Jurnal tidak valid.");
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_set_journal_status", {
      p_journal_id: journalId,
      p_status: status,
      p_reason: reason.trim() || undefined,
    });
    if (error) throw error;
    revalidateJournal(journalId);
    return ok(undefined, status === "inactive" ? "Jurnal dinonaktifkan. Riwayatnya tetap tersimpan." : "Jurnal diaktifkan kembali.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function addJournalSource(input: SourceInput): Promise<ActionResult> {
  try {
    const user = await assertAdmin();
    const parsed = sourceSchema.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali isian sumber.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    if (!v.url && !v.title) return fail("Isi URL atau judul sumber.", { url: "Isi URL atau judul." });
    const supabase = await createClient();
    const { error } = await supabase.from("journal_sources").insert({
      journal_id: v.journalId,
      source_type: v.sourceType,
      url: v.url || null,
      title: v.title || null,
      accessed_at: v.accessedAt || null,
      notes: v.notes || null,
      created_by: user.id,
    });
    if (error) throw error;
    revalidateJournal(v.journalId);
    return ok(undefined, "Sumber informasi ditambahkan.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function removeJournalSource(sourceId: string, journalId: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isUuid(sourceId)) return fail("Sumber tidak valid.");
    const supabase = await createClient();
    const { data: src } = await supabase.from("journal_sources").select("source_type").eq("id", sourceId).maybeSingle();
    if (src?.source_type === "sk_document") return fail("Sumber dokumen SK tidak dapat dihapus karena menjadi dasar riwayat akreditasi.");
    const { error } = await supabase.from("journal_sources").delete().eq("id", sourceId);
    if (error) throw error;
    revalidateJournal(journalId);
    return ok(undefined, "Sumber dihapus.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function mergeJournals(keepId: string, removeId: string, reason: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isUuid(keepId) || !isUuid(removeId) || keepId === removeId) return fail("Pilih dua jurnal yang berbeda.");
    if (reason.trim().length < 5) return fail("Tuliskan alasan penggabungan (minimal 5 karakter).");
    const supabase = await createClient();
    const { error } = await supabase.rpc("merge_journals", { p_keep: keepId, p_remove: removeId, p_reason: reason.trim() });
    if (error) throw error;
    revalidateJournal(keepId);
    revalidatePath("/admin/journals/duplicates");
    return ok(undefined, "Jurnal digabung. Riwayat akreditasi dipindahkan ke jurnal yang dipertahankan.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function setAccreditationStatus(
  accreditationId: string,
  status: "valid" | "superseded" | "revoked" | "under_review",
  note: string,
): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isUuid(accreditationId)) return fail("Data akreditasi tidak valid.");
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_set_accreditation_status", {
      p_accreditation_id: accreditationId,
      p_status: status,
      p_note: note,
    });
    if (error) throw error;
    revalidatePath("/admin/accreditations");
    revalidatePath("/admin/verification");
    revalidatePath("/app/journals");
    return ok(undefined, "Status akreditasi diperbarui dan tercatat di audit log.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function saveCategory(input: CategoryInput): Promise<ActionResult> {
  try {
    await assertAdmin();
    const parsed = categorySchema.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali isian kategori.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    const supabase = await createClient();
    const row = {
      name: v.name,
      slug: v.slug,
      description: v.description || null,
      keywords: splitList(v.keywords),
      sort_order: Number(v.sortOrder),
      is_active: v.isActive,
    };
    const { error } = v.id
      ? await supabase.from("journal_categories").update(row).eq("id", v.id)
      : await supabase.from("journal_categories").insert(row);
    if (error) {
      if (error.code === "23505") return fail("Nama atau slug kategori sudah dipakai.", { slug: "Sudah dipakai." });
      throw error;
    }
    revalidatePath("/admin/categories");
    revalidatePath("/app/journals");
    revalidatePath("/");
    return ok(undefined, v.id ? "Kategori diperbarui." : "Kategori ditambahkan.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isUuid(id)) return fail("Kategori tidak valid.");
    const supabase = await createClient();
    const { count } = await supabase
      .from("journal_category_relations")
      .select("journal_id", { count: "exact", head: true })
      .eq("category_id", id);
    if ((count ?? 0) > 0) {
      return fail(`Kategori masih dipakai ${count} jurnal. Nonaktifkan kategori atau pindahkan jurnalnya terlebih dahulu.`);
    }
    const { error } = await supabase.from("journal_categories").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/admin/categories");
    return ok(undefined, "Kategori dihapus.");
  } catch (error) {
    return toActionError(error);
  }
}
