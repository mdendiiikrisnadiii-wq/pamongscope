"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok, toActionError } from "@/lib/action-result";
import { assertUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { MAX_COMPARE } from "@/lib/constants";
import { isUuid } from "@/lib/utils";



export async function toggleSavedJournal(journalId: string, save: boolean): Promise<ActionResult<{ saved: boolean }>> {
  try {
    const user = await assertUser();
    if (!isUuid(journalId)) return fail("Jurnal tidak valid.");
    const supabase = await createClient();
    if (save) {
      const { error } = await supabase.from("saved_journals").upsert({ user_id: user.id, journal_id: journalId }, { onConflict: "user_id,journal_id", ignoreDuplicates: true });
      if (error) throw error;
    } else {
      const { error } = await supabase.from("saved_journals").delete().eq("user_id", user.id).eq("journal_id", journalId);
      if (error) throw error;
    }
    revalidatePath("/app/saved");
    revalidatePath("/app");
    return ok({ saved: save }, save ? "Jurnal disimpan ke daftar Anda." : "Jurnal dihapus dari daftar simpanan.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateSavedNote(journalId: string, note: string): Promise<ActionResult> {
  try {
    const user = await assertUser();
    if (!isUuid(journalId)) return fail("Jurnal tidak valid.");
    const clean = note.trim().slice(0, 1000);
    const supabase = await createClient();
    const { error } = await supabase.from("saved_journals").update({ note: clean || null }).eq("user_id", user.id).eq("journal_id", journalId);
    if (error) throw error;
    revalidatePath("/app/saved");
    return ok(undefined, "Catatan disimpan.");
  } catch (error) {
    return toActionError(error);
  }
}

async function activeSession(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data } = await supabase
    .from("comparison_sessions")
    .select("id, journal_ids")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

export async function addToComparison(journalId: string): Promise<ActionResult<{ count: number }>> {
  try {
    const user = await assertUser();
    if (!isUuid(journalId)) return fail("Jurnal tidak valid.");
    const supabase = await createClient();
    const { data: journal } = await supabase.from("journals").select("id").eq("id", journalId).eq("status", "active").maybeSingle();
    if (!journal) return fail("Jurnal tidak ditemukan.");
    const session = await activeSession(supabase, user.id);
    const ids = session?.journal_ids ?? [];
    if (ids.includes(journalId)) return ok({ count: ids.length }, "Jurnal sudah ada di perbandingan.");
    if (ids.length >= MAX_COMPARE) return fail(`Perbandingan maksimal ${MAX_COMPARE} jurnal. Hapus salah satu terlebih dahulu.`);
    const next = [...ids, journalId];
    const { error } = session
      ? await supabase.from("comparison_sessions").update({ journal_ids: next }).eq("id", session.id)
      : await supabase.from("comparison_sessions").insert({ user_id: user.id, journal_ids: next, is_active: true });
    if (error) throw error;
    revalidatePath("/app/compare");
    return ok({ count: next.length }, `Ditambahkan ke perbandingan (${next.length}/${MAX_COMPARE}).`);
  } catch (error) {
    return toActionError(error);
  }
}

export async function removeFromComparison(journalId: string): Promise<ActionResult<{ count: number }>> {
  try {
    const user = await assertUser();
    const supabase = await createClient();
    const session = await activeSession(supabase, user.id);
    if (!session) return ok({ count: 0 });
    const next = session.journal_ids.filter((id) => id !== journalId);
    const { error } = await supabase.from("comparison_sessions").update({ journal_ids: next }).eq("id", session.id);
    if (error) throw error;
    revalidatePath("/app/compare");
    return ok({ count: next.length }, "Dihapus dari perbandingan.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function clearComparison(): Promise<ActionResult> {
  try {
    const user = await assertUser();
    const supabase = await createClient();
    const { error } = await supabase.from("comparison_sessions").update({ journal_ids: [] }).eq("user_id", user.id).eq("is_active", true);
    if (error) throw error;
    revalidatePath("/app/compare");
    return ok(undefined, "Perbandingan dikosongkan.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Replace the active comparison with a list (e.g. from matcher results). */
export async function setComparison(journalIds: string[], analysisId?: string): Promise<ActionResult<{ count: number }>> {
  try {
    const user = await assertUser();
    const ids = [...new Set(journalIds.filter(isUuid))].slice(0, MAX_COMPARE);
    if (ids.length === 0) return fail("Pilih minimal satu jurnal.");
    const supabase = await createClient();
    const session = await activeSession(supabase, user.id);
    const row = { journal_ids: ids, analysis_id: analysisId && isUuid(analysisId) ? analysisId : null };
    const { error } = session
      ? await supabase.from("comparison_sessions").update(row).eq("id", session.id)
      : await supabase.from("comparison_sessions").insert({ user_id: user.id, is_active: true, ...row });
    if (error) throw error;
    revalidatePath("/app/compare");
    return ok({ count: ids.length });
  } catch (error) {
    return toActionError(error);
  }
}
