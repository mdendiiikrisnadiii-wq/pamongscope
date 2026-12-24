import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bookmark, Compass, FileText, ScanSearch, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatNumber } from "@/lib/format";
import { USER_TYPE_LABEL } from "@/lib/constants";

export const metadata: Metadata = { title: "Dashboard" };

type UserStats = {
  saved_count: number; analyses_count: number; comparison_count: number;
  journals_total: number; journals_accredited: number; documents_published: number;
};

const ANALYSIS_STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  completed: { label: "Selesai", tone: "success" },
  needs_more_info: { label: "Perlu dilengkapi", tone: "warning" },
  failed: { label: "Gagal", tone: "danger" },
  analyzing: { label: "Diproses", tone: "neutral" },
  matching: { label: "Mencocokkan", tone: "neutral" },
  draft: { label: "Draf", tone: "neutral" },
};

export default async function UserDashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const params = await searchParams;
  const supabase = await createClient();
  const [{ data: statsData }, { data: analyses }] = await Promise.all([
    supabase.rpc("user_dashboard_stats"),
    supabase.from("article_analyses").select("id, title, status, created_at, scored_count").order("created_at", { ascending: false }).limit(5),
  ]);
  const stats = (statsData ?? {}) as Partial<UserStats>;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={USER_TYPE_LABEL[user.userType]}
        title={`Selamat datang, ${user.fullName.split(" ")[0] || "Pengguna"}`}
        description="Temukan jurnal yang sesuai dengan artikel Anda, periksa status akreditasinya, lalu bandingkan sebelum memutuskan."
        actions={
          <Button asChild>
            <Link href="/app/matcher"><ScanSearch aria-hidden="true" /> Analisis artikel</Link>
          </Button>
        }
      />

      {params.akses === "ditolak" ? (
        <Alert tone="warning" title="Akses ditolak">Halaman administrator hanya dapat dibuka oleh akun administrator.</Alert>
      ) : null}
      {params.pesan === "sandi-diperbarui" ? <Alert tone="success" title="Kata sandi diperbarui" /> : null}

      <form action="/app/journals" method="get" role="search" className="flex flex-col gap-2 rounded-lg border border-line bg-white p-2 shadow-card sm:flex-row">
        <label htmlFor="dash-q" className="sr-only">Cari jurnal</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input id="dash-q" name="q" type="search" placeholder="Cari nama jurnal, ISSN, penerbit, atau topik"
            className="h-11 w-full rounded-md bg-transparent pl-10 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-navy-700" />
        </div>
        <Button type="submit">Cari</Button>
      </form>

      <section aria-labelledby="ringkasan" className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <h2 id="ringkasan" className="sr-only">Ringkasan</h2>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-3">
          {[
            ["Jurnal di database", stats.journals_total],
            ["Terakreditasi (SK terverifikasi)", stats.journals_accredited],
            ["Dokumen SK diterbitkan", stats.documents_published],
            ["Jurnal tersimpan", stats.saved_count],
            ["Analisis artikel", stats.analyses_count],
            ["Dalam perbandingan", stats.comparison_count],
          ].map(([label, value]) => (
            <div key={label as string} className="bg-white p-5">
              <p className="text-xs text-ink-muted">{label}</p>
              <p className="tabular mt-1 font-display text-3xl font-semibold text-navy-900">{formatNumber(value as number)}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-col justify-between rounded-lg bg-navy-900 p-6 text-white">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-gold-400">Langkah cepat</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li><Link className="flex items-center gap-2 hover:text-gold-400" href="/app/journals"><Compass className="size-4" aria-hidden="true" /> Jelajahi jurnal</Link></li>
              <li><Link className="flex items-center gap-2 hover:text-gold-400" href="/app/saved"><Bookmark className="size-4" aria-hidden="true" /> Jurnal tersimpan</Link></li>
              <li><Link className="flex items-center gap-2 hover:text-gold-400" href="/app/analyses"><FileText className="size-4" aria-hidden="true" /> Riwayat analisis</Link></li>
            </ul>
          </div>
          {stats.journals_total === 0 ? (
            <p className="mt-6 text-xs text-navy-200">Database jurnal masih kosong. Data muncul setelah operator menerbitkan SK akreditasi.</p>
          ) : null}
        </div>
      </section>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Analisis terbaru</CardTitle>
          <Link href="/app/analyses" className="flex items-center gap-1 text-sm text-navy-800 hover:underline">Semua <ArrowRight className="size-3.5" aria-hidden="true" /></Link>
        </CardHeader>
        <CardContent>
          {analyses && analyses.length > 0 ? (
            <ul className="divide-y divide-line">
              {analyses.map((a) => {
                const s = ANALYSIS_STATUS[a.status] ?? ANALYSIS_STATUS.draft;
                return (
                  <li key={a.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <Link href={`/app/matcher/${a.id}`} className="line-clamp-1 font-medium text-navy-900 hover:underline">{a.title}</Link>
                    <span className="flex items-center gap-3 text-xs text-ink-muted">
                      <Badge tone={s.tone}>{s.label}</Badge>
                      {formatDateTime(a.created_at)}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState icon={ScanSearch} title="Belum ada analisis" description="Mulai dengan memasukkan judul dan abstrak artikel Anda di AI Journal Matcher." action={<Button asChild variant="secondary"><Link href="/app/matcher">Buka AI Journal Matcher</Link></Button>} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
