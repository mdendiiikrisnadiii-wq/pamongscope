import type { Metadata } from "next";
import Link from "next/link";

import { DemoBadge } from "@/components/admin/status-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/misc";
import { getAIStatus } from "@/lib/ai";
import { requireUser } from "@/lib/auth/dal";
import { formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

import { MatcherForm } from "./matcher-form";

export const metadata: Metadata = { title: "AI Journal Matcher" };

export default async function MatcherPage() {
  const user = await requireUser();
  const ai = getAIStatus();
  const supabase = await createClient();
  const [{ data: categories }, { data: limits }, { count: journalCount }] = await Promise.all([
    supabase.from("journal_categories").select("id, name").eq("is_active", true).order("sort_order"),
    supabase.from("application_settings").select("value").eq("key", "upload_limits").maybeSingle(),
    supabase.from("journals").select("id", { count: "exact", head: true }).eq("status", "active"),
  ]);
  const maxMb = Number((limits?.value as { article_max_mb?: number } | null)?.article_max_mb) || 10;

  return (
    <div>
      <PageHeader
        eyebrow="AI Journal Matcher"
        title="Temukan jurnal yang sesuai dengan artikel Anda"
        description="AI membaca judul, abstrak dan naskah Anda tanpa mengubahnya, lalu menilai kesesuaian dengan Focus & Scope jurnal di database internal. Setiap skor disertai alasan, faktor yang tidak sesuai, dan data yang belum tersedia."
        actions={<Link href="/app/analyses" className="text-sm font-medium text-navy-700 underline underline-offset-4">Riwayat analisis</Link>}
      />
      {!ai.configured ? (
        <Alert tone="warning" title="Layanan AI belum dikonfigurasi">
          {ai.message} Hubungi administrator. Matcher tidak menampilkan hasil buatan saat AI belum tersedia.
        </Alert>
      ) : (
        <>
          {ai.isDemo ? (
            <Alert tone="warning" title="Mode demonstrasi" className="mb-6">
              <span className="inline-flex items-center gap-2"><DemoBadge /> AI berjalan dalam mode DEMO (heuristik lokal, bukan Claude). Hasil hanya untuk uji alur aplikasi.</span>
            </Alert>
          ) : null}
          {(journalCount ?? 0) === 0 ? (
            <Alert tone="info" title="Database jurnal masih kosong" className="mb-6">
              Analisis tetap dapat dijalankan, tetapi belum ada jurnal yang dapat direkomendasikan sampai administrator menerbitkan data jurnal.
            </Alert>
          ) : (
            <p className="mb-6 text-sm text-ink-muted">
              Kandidat dipilih dari <span className="font-semibold text-navy-900 tabular">{formatNumber(journalCount)}</span> jurnal aktif di database internal.
            </p>
          )}
          <MatcherForm userId={user.id} categories={categories ?? []} maxMb={maxMb} />
        </>
      )}
    </div>
  );
}
