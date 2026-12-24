import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Application Settings" };

export default async function SettingsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("application_settings").select("key, value");
  const get = (k: string) => data?.find((r) => r.key === k)?.value;
  const limits = (get("upload_limits") ?? {}) as { sk_max_mb?: number; article_max_mb?: number };
  return (
    <div className="max-w-4xl">
      <PageHeader
        eyebrow="Application Settings"
        title="Pengaturan aplikasi"
        description="Setiap perubahan tercatat di Audit Logs beserta nilai sebelum dan sesudahnya."
      />
      <SettingsForm
        initial={{
          registrationMode: get("registration_mode") === "approval" ? "approval" : "open",
          skMaxMb: Number(limits.sk_max_mb ?? 50),
          articleMaxMb: Number(limits.article_max_mb ?? 10),
          analysisRetentionDays: Number(get("analysis_retention_days") ?? 365),
          matcherCandidateLimit: Number(get("matcher_candidate_limit") ?? 25),
          extractionPagesPerChunk: Number(get("extraction_pages_per_chunk") ?? 2),
        }}
      />
    </div>
  );
}
