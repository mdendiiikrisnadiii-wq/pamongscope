"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { type ActionResult, fail, ok, toActionError, zodFieldErrors } from "@/lib/action-result";
import { assertUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { type ProfileInput, changePasswordSchema, profileSchema } from "@/lib/validation/auth";

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  try {
    const user = await assertUser();
    const parsed = profileSchema.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali isian profil.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    const supabase = await createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: v.fullName,
        user_type: v.userType,
        institution: v.institution || null,
        unit: v.unit || null,
        identity_number: v.identityNumber || null,
      })
      .eq("id", user.id);
    if (error) throw error;
    await supabase.from("user_activity_logs").insert({ user_id: user.id, activity: "profile_update" });
    revalidatePath("/app", "layout");
    return ok(undefined, "Profil diperbarui.");
  } catch (error) {
    return toActionError(error);
  }
}

const passwordChange = z
  .object({ currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi.") })
  .and(changePasswordSchema);

export async function changePassword(input: { currentPassword: string; password: string; confirmPassword: string }): Promise<ActionResult> {
  try {
    const user = await assertUser();
    const parsed = passwordChange.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali isian kata sandi.", zodFieldErrors(parsed.error.issues));
    if (parsed.data.currentPassword === parsed.data.password) {
      return fail("Kata sandi baru harus berbeda.", { password: "Gunakan kata sandi yang berbeda." });
    }
    const supabase = await createClient();
    // Re-authenticate so a hijacked session alone cannot change the password.
    const { error: authError } = await supabase.auth.signInWithPassword({ email: user.email, password: parsed.data.currentPassword });
    if (authError) return fail("Kata sandi saat ini salah.", { currentPassword: "Kata sandi saat ini salah." });
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) {
      if (/weak|pwned|leaked/i.test(error.message)) return fail("Kata sandi terlalu lemah atau pernah bocor. Pilih kata sandi lain.", { password: "Pilih kata sandi lain." });
      throw error;
    }
    await supabase.from("user_activity_logs").insert({ user_id: user.id, activity: "password_change" });
    return ok(undefined, "Kata sandi diperbarui.");
  } catch (error) {
    return toActionError(error);
  }
}
