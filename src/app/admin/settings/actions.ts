"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok, toActionError, zodFieldErrors } from "@/lib/action-result";
import { isAIError, runAI } from "@/lib/ai";
import { assertAdmin } from "@/lib/auth/dal";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { type AISettingsInput, type AppSettingsInput, aiSettingsSchema, appSettingsSchema } from "@/lib/validation/settings";

async function upsertSettings(rows: { key: string; value: NonNullable<Json> }[], userId: string) {
  const supabase = await createClient();
  for (const r of rows) {
    // Row-level audit trigger on application_settings records old and new values.
    const { error } = await supabase.from("application_settings").update({ value: r.value, updated_by: userId }).eq("key", r.key);
    if (error) throw error;
  }
}

export async function saveAppSettings(input: AppSettingsInput): Promise<ActionResult> {
  try {
    const me = await assertAdmin();
    const parsed = appSettingsSchema.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali pengaturan.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    await upsertSettings(
      [
        { key: "registration_mode", value: v.registrationMode },
        { key: "upload_limits", value: { sk_max_mb: v.skMaxMb, article_max_mb: v.articleMaxMb } },
        { key: "analysis_retention_days", value: v.analysisRetentionDays },
        { key: "matcher_candidate_limit", value: v.matcherCandidateLimit },
        { key: "extraction_pages_per_chunk", value: v.extractionPagesPerChunk },
      ],
      me.id,
    );
    revalidatePath("/admin/settings");
    revalidatePath("/register");
    return ok(undefined, "Pengaturan aplikasi disimpan.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function saveAISettings(input: AISettingsInput): Promise<ActionResult> {
  try {
    const me = await assertAdmin();
    const parsed = aiSettingsSchema.safeParse(input);
    if (!parsed.success) return fail("Periksa kembali konfigurasi AI.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    await upsertSettings(
      [
        { key: "matching_weights", value: { scope: v.scope, topic: v.topic, methodology: v.methodology, keyword: v.keyword, subject: v.subject } },
        { key: "ai_rate_limit", value: { user_per_hour: v.userPerHour, admin_per_hour: v.adminPerHour } },
      ],
      me.id,
    );
    revalidatePath("/admin/ai");
    return ok(undefined, "Konfigurasi AI disimpan. Bobot baru berlaku untuk analisis berikutnya.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function testAIConnection(): Promise<ActionResult<{ model: string; reply: string; durationMs: number; isDemo: boolean }>> {
  try {
    const me = await assertAdmin();
    const supabase = await createClient();
    const res = await runAI({ supabase, userId: me.id, feature: "connection_test", run: (p) => p.testConnection() });
    return ok({ model: res.model, reply: res.data.reply.slice(0, 200), durationMs: res.durationMs, isDemo: res.isDemo }, "Koneksi AI berhasil.");
  } catch (error) {
    if (isAIError(error)) return fail(error.message);
    return toActionError(error);
  }
}
