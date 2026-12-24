"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok, toActionError } from "@/lib/action-result";
import { assertAdmin } from "@/lib/auth/dal";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

/** Block or restore sign-in at the Auth layer as well, so a suspended account cannot refresh its session. */
async function setAuthBan(userId: string, banned: boolean): Promise<string | null> {
  const admin = createAdminClient();
  if (!admin) return "SUPABASE_SECRET_KEY belum dikonfigurasi: status tersimpan, tetapi sesi aktif pengguna baru berakhir saat token kedaluwarsa.";
  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: banned ? "876000h" : "none" });
  if (error) {
    console.error("[auth-ban]", error);
    return "Status tersimpan, tetapi pemblokiran login di layanan autentikasi gagal. Coba ulangi.";
  }
  return null;
}

export async function setUserStatus(userId: string, status: "active" | "suspended", reason: string): Promise<ActionResult> {
  try {
    const me = await assertAdmin();
    if (!isUuid(userId)) return fail("Pengguna tidak valid.");
    if (userId === me.id) return fail("Administrator tidak dapat mengubah status akunnya sendiri.");
    const clean = reason.trim().slice(0, 500);
    if (status === "suspended" && clean.length < 5) return fail("Alasan penangguhan wajib diisi (minimal 5 karakter).");
    const supabase = await createClient();
    const { data: before } = await supabase.from("profiles").select("status").eq("id", userId).maybeSingle();
    if (!before) return fail("Pengguna tidak ditemukan.");
    const { error } = await supabase
      .from("profiles")
      .update({ status, status_reason: status === "suspended" ? clean : clean || null })
      .eq("id", userId);
    if (error) throw error;
    const warning = before.status === "suspended" || status === "suspended" ? await setAuthBan(userId, status === "suspended") : null;
    revalidatePath("/admin/users");
    const msg = status === "active" ? (before.status === "pending" ? "Akun disetujui dan aktif." : "Akun diaktifkan kembali.") : "Akun ditangguhkan.";
    return ok(undefined, warning ? `${msg} ${warning}` : msg);
  } catch (error) {
    return toActionError(error);
  }
}

export async function setUserRole(userId: string, role: "user" | "admin"): Promise<ActionResult> {
  try {
    const me = await assertAdmin();
    if (!isUuid(userId)) return fail("Pengguna tidak valid.");
    if (userId === me.id) return fail("Administrator tidak dapat mengubah perannya sendiri.");
    const supabase = await createClient();
    const { data: target } = await supabase.from("profiles").select("status").eq("id", userId).maybeSingle();
    if (!target) return fail("Pengguna tidak ditemukan.");
    if (role === "admin" && target.status !== "active") return fail("Hanya akun aktif yang dapat dijadikan administrator.");
    const { error } = await supabase.from("profiles").update({ role }).eq("id", userId);
    if (error) throw error;
    revalidatePath("/admin/users");
    return ok(undefined, role === "admin" ? "Pengguna dijadikan administrator." : "Hak administrator dicabut.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function sendPasswordReset(userId: string): Promise<ActionResult> {
  try {
    await assertAdmin();
    if (!isUuid(userId)) return fail("Pengguna tidak valid.");
    const supabase = await createClient();
    const { data: target } = await supabase.from("profiles").select("email").eq("id", userId).maybeSingle();
    if (!target) return fail("Pengguna tidak ditemukan.");
    const { error } = await supabase.auth.resetPasswordForEmail(target.email, {
      redirectTo: `${publicEnv.siteUrl}/auth/callback?next=/reset-password`,
    });
    if (error) throw error;
    return ok(undefined, "Tautan atur ulang kata sandi dikirim ke email pengguna. Administrator tidak pernah melihat kata sandi.");
  } catch (error) {
    return toActionError(error);
  }
}
