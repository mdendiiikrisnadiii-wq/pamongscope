import type { Metadata } from "next";
import Link from "next/link";
import { FileText, ScanSearch } from "lucide-react";

import { DemoBadge } from "@/components/admin/status-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Pagination, buildHref } from "@/components/layout/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth/dal";
import { MATCH_CATEGORY_LABEL } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/utils";

import { DeleteAnalysisButton } from "./delete-analysis-button";

export const metadata: Metadata = { title: "My Article Analysis" };

const PAGE_SIZE = 15;
const STATUS: Record<string, { label: string; tone: "neutral" | "navy" | "success" | "warning" | "danger" }> = {
  draft: { label: "Draf", tone: "neutral" },
  analyzing: { label: "Belum selesai", tone: "warning" },
  matching: { label: "Belum selesai", tone: "warning" },
  needs_more_info: { label: "Perlu dilengkapi", tone: "warning" },
  completed: { label: "Selesai", tone: "success" },
  failed: { label: "Gagal", tone: "danger" },
};

export default async function AnalysesPage({ searchParams }: PageProps<"/app/analyses">) {
  const user = await requireUser();
  const page = Math.max(1, Number(firstParam((await searchParams).page)) || 1);
  const supabase = await createClient();
  const { data: rows, count } = await supabase
    .from("article_analyses")
    .select("id, title, status, is_demo, scored_count, created_at, source_type, journal_recommendations(position, total_score, match_category, journal_snapshot)", { count: "exact" })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <div className="max-w-5xl">
      <PageHeader
        eyebrow="My Article Analysis"
        title="Riwayat analisis artikel"
        description="Hanya Anda yang dapat melihat analisis dan teks naskah Anda. Menghapus analisis menghapus teks naskah dan rekomendasinya secara permanen."
        actions={<Button asChild variant="gold"><Link href="/app/matcher"><ScanSearch aria-hidden="true" /> Analisis baru</Link></Button>}
      />
      {rows && rows.length ? (
        <>
          <ul className="space-y-3">
            {rows.map((a) => {
              const recs = [...(a.journal_recommendations ?? [])].sort((x, y) => x.position - y.position);
              const top = recs[0];
              const snap = top?.journal_snapshot as { name?: string } | null;
              const st = STATUS[a.status] ?? STATUS.draft!;
              return (
                <li key={a.id} className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4 shadow-card sm:flex-row sm:items-center">
                  <FileText className="hidden size-5 shrink-0 text-navy-700 sm:block" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/matcher/${a.id}`} className="font-medium text-navy-900 hover:underline">{a.title}</Link>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {formatDateTime(a.created_at)} · {a.source_type === "manual" ? "input manual" : `naskah ${a.source_type.toUpperCase()}`}
                      {a.status === "completed" ? ` · ${a.scored_count} jurnal dinilai` : ""}
                    </p>
                    {top && snap?.name ? (
                      <p className="mt-1 text-xs">
                        Teratas: <span className="font-medium">{snap.name}</span> — {Math.round(Number(top.total_score ?? 0))}/100, {MATCH_CATEGORY_LABEL[top.match_category]?.toLowerCase()}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    {a.is_demo ? <DemoBadge /> : null}
                    <Badge tone={st.tone}>{st.label}</Badge>
                    <DeleteAnalysisButton id={a.id} title={a.title} />
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination page={page} totalPages={totalPages} hrefFor={(p) => buildHref("/app/analyses", { page: p })} />
        </>
      ) : (
        <EmptyState
          icon={ScanSearch}
          title="Belum ada analisis"
          description="Masukkan judul dan abstrak artikel Anda untuk mendapatkan rekomendasi jurnal dari database internal."
          action={<Button asChild><Link href="/app/matcher">Mulai analisis</Link></Button>}
        />
      )}
    </div>
  );
}
