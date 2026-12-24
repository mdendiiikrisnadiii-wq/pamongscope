import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SearchX } from "lucide-react";

import { DemoBadge } from "@/components/admin/status-badges";
import { type Recommendation, RecommendationCard } from "@/components/journals/recommendation-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Alert, EmptyState } from "@/components/ui/misc";
import type { ArticleAnalysis } from "@/lib/ai/schemas";
import { requireUser } from "@/lib/auth/dal";
import { ANALYSIS_ARTICLE_TYPE_LABEL } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { firstParam, isUuid } from "@/lib/utils";

import { AnalysisRunner } from "./analysis-runner";
import { CompareTopButton } from "./compare-top-button";
import { CompleteInputForm } from "./complete-input-form";

export const metadata: Metadata = { title: "Hasil analisis artikel" };

const COMPLETENESS = {
  sufficient: { label: "Data artikel memadai", tone: "success" },
  partial: { label: "Data artikel sebagian", tone: "warning" },
  insufficient: { label: "Data artikel belum cukup", tone: "danger" },
} as const;

function Aspect({ n, label, value }: { n: number; label: string; value: React.ReactNode }) {
  const empty = value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
  return (
    <div className="grid grid-cols-[1.75rem_1fr] gap-x-2 border-b border-line py-3 last:border-b-0">
      <span className="text-xs font-semibold text-ink-subtle tabular">{String(n).padStart(2, "0")}</span>
      <div className="min-w-0">
        <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</dt>
        <dd className="mt-0.5 text-sm">
          {empty ? <span className="italic text-ink-muted">Tidak disebutkan dalam naskah</span> : Array.isArray(value) ? value.join(", ") : value}
        </dd>
      </div>
    </div>
  );
}

export default async function AnalysisResultPage({ params, searchParams }: PageProps<"/app/matcher/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const showAll = firstParam((await searchParams).semua) === "1";
  const supabase = await createClient();
  const { data: a } = await supabase
    .from("article_analyses")
    .select("id, title, abstract, keywords, field_of_study, preferences, source_type, source_filename, status, completeness, missing_information, analysis, ai_model, is_demo, candidate_count, scored_count, error_message, created_at, completed_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!a) notFound();

  const analysis = a.analysis as unknown as ArticleAnalysis | null;
  const [{ data: recs }, { data: savedRows }, { data: compare }] = await Promise.all([
    a.status === "completed"
      ? supabase.from("journal_recommendations").select("*").eq("analysis_id", a.id).order("position")
      : Promise.resolve({ data: [] }),
    supabase.from("saved_journals").select("journal_id").eq("user_id", user.id),
    supabase.from("comparison_sessions").select("journal_ids").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle(),
  ]);
  const all = (recs ?? []) as unknown as Recommendation[];
  const meeting = all.filter((r) => r.meets_preferences);
  const visible = showAll ? all : meeting;
  const hidden = all.length - meeting.length;
  const saved = new Set((savedRows ?? []).map((s) => s.journal_id));
  const compareIds = new Set(compare?.journal_ids ?? []);
  const processing = a.status === "analyzing" || a.status === "matching" || a.status === "draft" || a.status === "failed";

  return (
    <div>
      <PageHeader
        eyebrow="AI Journal Matcher"
        title={a.title}
        breadcrumbs={[{ label: "Riwayat analisis", href: "/app/analyses" }]}
        description={
          <span className="flex flex-wrap items-center gap-2 text-xs">
            {a.is_demo ? <DemoBadge /> : null}
            {a.completeness ? <Badge tone={COMPLETENESS[a.completeness as keyof typeof COMPLETENESS].tone}>{COMPLETENESS[a.completeness as keyof typeof COMPLETENESS].label}</Badge> : null}
            <span>Dibuat {formatDateTime(a.created_at)}</span>
            {a.source_filename ? <span>· naskah {a.source_filename}</span> : null}
            {a.ai_model ? <span>· model {a.ai_model}</span> : null}
          </span>
        }
        actions={
          <Link href="/app/matcher" className="text-sm font-medium text-navy-700 underline underline-offset-4">Analisis artikel lain</Link>
        }
      />

      {a.is_demo ? (
        <Alert tone="warning" title="Hasil DEMO" className="mb-6">
          Analisis ini dibuat oleh penyedia AI demonstrasi (heuristik lokal), bukan Claude. Jangan gunakan untuk keputusan publikasi.
        </Alert>
      ) : null}

      {processing ? <AnalysisRunner analysisId={a.id} initialStatus={a.status} initialError={a.error_message} /> : null}

      {a.status === "needs_more_info" ? (
        <section className="rounded-lg border border-line bg-white p-6 shadow-card">
          <Alert tone="warning" title="Data artikel belum cukup untuk rekomendasi yang dapat dipertanggungjawabkan">
            AI tidak melengkapi artikel Anda. Tambahkan informasi berikut, lalu jalankan analisis ulang:
            <ul className="mt-2 list-disc pl-5">
              {a.missing_information.map((m, i) => <li key={i}>{m}</li>)}
            </ul>
          </Alert>
          <div className="mt-6 max-w-3xl">
            <CompleteInputForm analysisId={a.id} abstract={a.abstract ?? ""} keywords={a.keywords.join(", ")} />
          </div>
        </section>
      ) : null}

      {analysis ? (
        <div className="mt-6 grid gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
          <aside>
            <section aria-labelledby="an-h" className="rounded-lg border border-line bg-white p-5 shadow-card xl:sticky xl:top-6">
              <h2 id="an-h" className="text-lg font-semibold">Analisis artikel</h2>
              <p className="mt-1 text-xs text-ink-muted">Ringkasan dari teks Anda. Artikel tidak diubah.</p>
              <dl className="mt-3">
                <Aspect n={1} label="Judul" value={a.title} />
                <Aspect n={2} label="Ringkasan abstrak" value={analysis.abstract_summary} />
                <Aspect n={3} label="Topik utama" value={analysis.main_topic} />
                <Aspect n={4} label="Tujuan penelitian" value={analysis.research_objective} />
                <Aspect n={5} label="Variabel / konsep utama" value={analysis.key_concepts} />
                <Aspect n={6} label="Bidang ilmu" value={[analysis.field_of_study, ...analysis.sub_fields].filter(Boolean).join(" · ")} />
                <Aspect n={7} label="Kata kunci" value={analysis.keywords} />
                <Aspect n={8} label="Metodologi" value={analysis.methodology} />
                <Aspect n={9} label="Jenis artikel" value={ANALYSIS_ARTICLE_TYPE_LABEL[analysis.article_type] ?? analysis.article_type} />
                <Aspect n={10} label="Kontribusi" value={analysis.contribution} />
              </dl>
              {a.completeness === "partial" && a.missing_information.length ? (
                <div className="mt-4 rounded-md bg-warning-50 p-3 text-xs text-warning-800">
                  <p className="font-semibold">Rekomendasi akan lebih akurat bila Anda menambahkan:</p>
                  <ul className="mt-1 list-disc pl-4">
                    {a.missing_information.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              ) : null}
            </section>
          </aside>

          {a.status === "completed" ? (
            <section aria-labelledby="rec-h" className="min-w-0">
              <div className="mb-4 flex flex-wrap items-end gap-3">
                <div className="mr-auto">
                  <h2 id="rec-h" className="text-xl font-semibold">Rekomendasi jurnal</h2>
                  <p className="text-sm text-ink-muted">
                    {a.candidate_count} kandidat dari database internal dinilai · {meeting.length} memenuhi preferensi Anda
                  </p>
                </div>
                {all.length ? (
                  <nav aria-label="Saring hasil" className="flex rounded-md border border-line-strong bg-white p-0.5 text-sm">
                    <Link
                      href={`/app/matcher/${a.id}`}
                      aria-current={!showAll ? "true" : undefined}
                      className={!showAll ? "rounded-sm bg-navy-900 px-3 py-1.5 text-white" : "rounded-sm px-3 py-1.5 text-navy-700 hover:bg-navy-50"}
                    >
                      Sesuai preferensi ({meeting.length})
                    </Link>
                    <Link
                      href={`/app/matcher/${a.id}?semua=1`}
                      aria-current={showAll ? "true" : undefined}
                      className={showAll ? "rounded-sm bg-navy-900 px-3 py-1.5 text-white" : "rounded-sm px-3 py-1.5 text-navy-700 hover:bg-navy-50"}
                    >
                      Semua ({all.length})
                    </Link>
                  </nav>
                ) : null}
                {visible.length > 1 ? <CompareTopButton journalIds={visible.slice(0, 5).map((r) => r.journal_id)} analysisId={a.id} /> : null}
              </div>
              <p className="mb-4 rounded-md border border-line bg-white px-4 py-3 text-xs text-ink-muted">
                Skor menggambarkan kesesuaian ilmiah artikel dengan data jurnal (scope, topik, metodologi, kata kunci, bidang ilmu), bukan peluang diterima.
                Keputusan redaksi bergantung pada kualitas naskah dan proses review jurnal. Peringkat SINTA tidak memengaruhi skor.
              </p>
              {visible.length ? (
                <ol className="space-y-5">
                  {visible.map((r) => (
                    <li key={r.id}>
                      <RecommendationCard r={r} saved={saved.has(r.journal_id)} inCompare={compareIds.has(r.journal_id)} />
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState
                  icon={SearchX}
                  title={all.length ? "Tidak ada jurnal yang memenuhi semua preferensi" : "Belum ada jurnal yang relevan di database"}
                  description={
                    all.length
                      ? `${hidden} jurnal dinilai tetapi tidak memenuhi preferensi. Lihat semua hasil untuk membaca alasannya.`
                      : "Database internal belum memuat jurnal dengan topik atau bidang yang dekat dengan artikel ini. PAMONGSCOPE tidak merekomendasikan jurnal di luar database."
                  }
                  action={all.length ? <Link className="text-sm font-medium text-navy-700 underline" href={`/app/matcher/${a.id}?semua=1`}>Tampilkan semua hasil</Link> : undefined}
                />
              )}
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
