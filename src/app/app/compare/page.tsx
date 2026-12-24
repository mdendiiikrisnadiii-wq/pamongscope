import type { Metadata } from "next";
import Link from "next/link";
import { Columns3, ExternalLink } from "lucide-react";

import { AccreditationStateBadge, RankBadge } from "@/components/journals/accreditation-badges";
import { JournalLogo } from "@/components/journals/journal-logo";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth/dal";
import { ARTICLE_TYPE_LABEL, INDEXING_LABEL, LANGUAGE_LABEL, MATCH_CATEGORY_LABEL, MAX_COMPARE } from "@/lib/constants";
import { formatApc, formatDate, formatVolumeRange } from "@/lib/format";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { ClearComparisonButton, RemoveFromComparisonButton } from "./compare-controls";

export const metadata: Metadata = { title: "Journal Comparison" };

function ExtLink({ href, label }: { href: string | null | undefined; label: string }) {
  if (!href) return <span className="text-ink-muted">Belum tercatat</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-navy-700 underline">
      {label} <ExternalLink className="size-3" aria-hidden="true" /><span className="sr-only">(tab baru)</span>
    </a>
  );
}

export default async function ComparePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("comparison_sessions")
    .select("id, journal_ids, analysis_id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const ids = session?.journal_ids ?? [];

  if (ids.length === 0) {
    return (
      <div>
        <PageHeader eyebrow="Journal Comparison" title="Bandingkan jurnal" description={`Bandingkan hingga ${MAX_COMPARE} jurnal secara berdampingan.`} />
        <EmptyState
          icon={Columns3}
          title="Belum ada jurnal untuk dibandingkan"
          description="Tekan tombol Bandingkan pada kartu jurnal di Explorer, halaman detail, atau hasil AI Journal Matcher."
          action={<Button asChild><Link href="/app/journals">Buka Journal Explorer</Link></Button>}
        />
      </div>
    );
  }

  const [{ data: journals }, { data: scopes }, { data: acc }, { data: rels }, { data: recs }, { data: analysis }] = await Promise.all([
    supabase.from("journals").select("id, name, publisher, print_issn, online_issn, journal_metadata(*)").in("id", ids).eq("status", "active"),
    supabase.from("journal_scopes").select("journal_id, focus_scope").in("journal_id", ids).eq("is_current", true),
    supabase.from("journal_current_accreditation").select("*").in("journal_id", ids),
    supabase.from("journal_category_relations").select("journal_id, journal_categories(name)").in("journal_id", ids),
    session?.analysis_id
      ? supabase.from("journal_recommendations").select("journal_id, total_score, match_category, scope_available").eq("analysis_id", session.analysis_id).in("journal_id", ids)
      : Promise.resolve({ data: null }),
    session?.analysis_id
      ? supabase.from("article_analyses").select("id, title").eq("id", session.analysis_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const order = new Map(ids.map((id, i) => [id, i]));
  const cols = (journals ?? [])
    .map((j) => ({
      ...j,
      meta: (Array.isArray(j.journal_metadata) ? j.journal_metadata[0] : j.journal_metadata) as Tables<"journal_metadata"> | null,
      scope: scopes?.find((s) => s.journal_id === j.id)?.focus_scope ?? null,
      acc: acc?.find((a) => a.journal_id === j.id) ?? null,
      cats: (rels ?? [])
        .filter((r) => r.journal_id === j.id)
        .map((r) => (Array.isArray(r.journal_categories) ? r.journal_categories[0]?.name : r.journal_categories?.name))
        .filter(Boolean) as string[],
      rec: recs?.find((r) => r.journal_id === j.id) ?? null,
    }))
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

  const rows: { label: string; render: (c: (typeof cols)[number]) => React.ReactNode }[] = [
    ...(recs
      ? [
          {
            label: "Skor kesesuaian artikel",
            render: (c: (typeof cols)[number]) =>
              c.rec ? (
                <span>
                  <span className="font-display text-xl font-semibold tabular">{Math.round(Number(c.rec.total_score ?? 0))}</span>/100
                  <span className="block text-xs text-ink-muted">{MATCH_CATEGORY_LABEL[c.rec.match_category]}</span>
                </span>
              ) : (
                <span className="text-ink-muted">Tidak dinilai pada analisis ini</span>
              ),
          },
        ]
      : []),
    {
      label: "Peringkat SINTA",
      render: (c) => (
        <span className="flex flex-wrap gap-1">
          <RankBadge rank={c.acc?.rank} muted={c.acc?.state === "period_ended"} />
          <AccreditationStateBadge state={c.acc?.state} />
        </span>
      ),
    },
    { label: "Nomor SK", render: (c) => <span className="wrap-anywhere">{c.acc?.decree_number ?? "—"}</span> },
    {
      label: "Masa berlaku",
      render: (c) =>
        c.acc ? (
          <span>
            {formatDate(c.acc.effective_start)} – {formatDate(c.acc.effective_end)}
            {formatVolumeRange(c.acc) ? <span className="block text-xs text-ink-muted">{formatVolumeRange(c.acc)}</span> : null}
          </span>
        ) : "—",
    },
    { label: "Terakhir diverifikasi", render: (c) => formatDate(c.acc?.verified_at ?? c.meta?.metadata_verified_at ?? null) },
    { label: "Focus & Scope", render: (c) => (c.scope ? <span className="line-clamp-6 text-xs leading-relaxed">{c.scope}</span> : <span className="text-ink-muted">Belum tersedia</span>) },
    { label: "Bidang ilmu", render: (c) => (c.cats.length ? c.cats.join(", ") : "—") },
    { label: "Subject areas", render: (c) => (c.meta?.subject_areas?.length ? c.meta.subject_areas.slice(0, 8).join(", ") : "—") },
    { label: "Jenis artikel", render: (c) => (c.meta?.article_types?.length ? c.meta.article_types.map((t) => ARTICLE_TYPE_LABEL[t] ?? t).join(", ") : "—") },
    { label: "APC", render: (c) => formatApc(c.meta?.apc_status, c.meta?.apc_amount, c.meta?.apc_currency ?? "IDR") },
    { label: "Frekuensi terbit", render: (c) => c.meta?.publication_frequency ?? (c.meta?.issues_per_year ? `${c.meta.issues_per_year}× per tahun` : "—") },
    { label: "Bahasa", render: (c) => (c.meta?.languages?.length ? c.meta.languages.map((l) => LANGUAGE_LABEL[l] ?? l).join(", ") : "—") },
    { label: "Indeksasi", render: (c) => (c.meta?.indexing?.length ? c.meta.indexing.map((i) => INDEXING_LABEL[i] ?? i).join(", ") : "—") },
    { label: "Penerbit", render: (c) => c.publisher ?? "—" },
    { label: "ISSN", render: (c) => <span className="tabular">{[c.print_issn && `p ${c.print_issn}`, c.online_issn && `e ${c.online_issn}`].filter(Boolean).join(" · ") || "—"}</span> },
    { label: "Website", render: (c) => <ExtLink href={c.meta?.website_url} label="Buka situs" /> },
    { label: "Submission", render: (c) => <ExtLink href={c.meta?.submission_url} label="Halaman submission" /> },
    { label: "Author Guidelines", render: (c) => <ExtLink href={c.meta?.author_guidelines_url} label="Panduan penulis" /> },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Journal Comparison"
        title="Bandingkan jurnal"
        description={`${cols.length} dari ${MAX_COMPARE} jurnal. Peringkat SINTA tertinggi belum tentu pilihan terbaik: pertimbangkan kesesuaian scope, jenis artikel, biaya dan waktu terbit.`}
        actions={<ClearComparisonButton />}
      />
      {analysis ? (
        <p className="mb-4 text-sm text-ink-muted">
          Skor kesesuaian dari analisis <Link href={`/app/matcher/${analysis.id}`} className="font-medium text-navy-700 underline">{analysis.title}</Link>. Skor bukan peluang diterima.
        </p>
      ) : null}
      <div className="relative overflow-x-auto rounded-lg border border-line bg-white shadow-card">
        <table className="w-full min-w-[48rem] border-collapse text-sm">
          <caption className="sr-only">Perbandingan jurnal</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-44 border-b border-r border-line bg-paper p-3 text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">Kriteria</th>
              {cols.map((c) => (
                <th key={c.id} scope="col" className="min-w-52 border-b border-line p-3 text-left align-top font-normal">
                  <div className="flex items-start gap-2">
                    <JournalLogo name={c.name} url={c.meta?.logo_url} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/app/journals/${c.id}`} className="font-semibold text-navy-900 hover:underline">{c.name}</Link>
                    </div>
                    <RemoveFromComparisonButton journalId={c.id} name={c.name} />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="align-top">
                <th scope="row" className="sticky left-0 z-10 border-b border-r border-line bg-paper p-3 text-left text-xs font-medium text-ink-muted">{r.label}</th>
                {cols.map((c) => (
                  <td key={c.id} className="border-b border-line p-3">{r.render(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cols.length < MAX_COMPARE ? (
        <p className="mt-4 text-sm">
          <Link href="/app/journals" className="font-medium text-navy-700 underline">Tambah jurnal dari Explorer</Link>
          <span className="text-ink-muted"> ({MAX_COMPARE - cols.length} slot tersisa)</span>
        </p>
      ) : null}
    </div>
  );
}
