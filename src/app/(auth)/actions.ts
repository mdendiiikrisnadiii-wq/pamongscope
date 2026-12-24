"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import {
  forgotPasswordSchema, loginSchema, newPasswordSchema, registerSchema, safeNextPath,
  type LoginInput, type RegisterInput,
} from "@/lib/validation/auth";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";

export async function signInAction(input: LoginInput, next?: string): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fail("Periksa kembali isian Anda.", zodFieldErrors(parsed.error.issues));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    return fail("Email atau kata sandi salah, atau email belum dikonfirmasi.");
  }

  const { data: profile } = await supabase.from("profiles").select("role, status").eq("id", data.user.id).maybeSingle();
  if (!profile) {
    await supabase.auth.signOut();
    return fail("Profil akun tidak ditemukan. Hubungi administrator.");
  }
  if (profile.status !== "active") redirect("/account-status");

  await supabase.from("user_activity_logs").insert({ user_id: data.user.id, activity: "login" });
  await supabase.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", data.user.id);

  const fallback = profile.role === "admin" ? "/admin" : "/app";
  let target = safeNextPath(next, fallback);
  if (target.startsWith("/admin") && profile.role !== "admin") target = "/app";
  redirect(target);
}

export async function signUpAction(input: RegisterInput): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return fail("Periksa kembali isian Anda.", zodFieldErrors(parsed.error.issues));
  const { email, password, fullName, userType, institution } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Role is never accepted from the client; the database always assigns "user".
      data: { full_name: fullName, user_type: userType, institution: institution || null },
      emailRedirectTo: `${publicEnv.siteUrl}/auth/callback?next=/app`,
    },
  });
  if (error) {
    if (/already registered|already exists/i.test(error.message)) {
      return fail("Email sudah terdaftar. Silakan masuk atau gunakan fitur lupa kata sandi.");
    }
    if (/weak|password/i.test(error.message)) return fail("Kata sandi belum memenuhi syarat keamanan.");
    return fail("Pendaftaran gagal. Silakan coba lagi.");
  }

  if (data.session && data.user) {
    const { data: profile } = await supabase.from("profiles").select("status").eq("id", data.user.id).maybeSingle();
    if (profile?.status !== "active") redirect("/account-status");
    redirect("/app");
  }
  return ok({ needsConfirmation: true }, "Pendaftaran berhasil. Periksa email Anda untuk konfirmasi akun.");
}

export async function forgotPasswordAction(input: { email: string }): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Periksa kembali isian Anda.", zodFieldErrors(parsed.error.issues));
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv.siteUrl}/auth/callback?next=/reset-password`,
  });
  // Same response whether or not the email exists (no account enumeration).
  return ok(undefined, "Jika email terdaftar, tautan atur ulang kata sandi telah dikirim.");
}

export async function resetPasswordAction(input: { password: string; confirmPassword: string }): Promise<ActionResult> {
  const parsed = newPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Periksa kembali isian Anda.", zodFieldErrors(parsed.error.issues));
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return fail("Tautan atur ulang sudah kedaluwarsa. Minta tautan baru.");
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fail("Kata sandi gagal diperbarui. Gunakan kata sandi yang berbeda dari sebelumnya.");
  redirect("/app?pesan=sandi-diperbarui");
}
