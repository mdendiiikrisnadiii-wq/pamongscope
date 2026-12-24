import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, FileText, Search } from "lucide-react";

import { AccreditationStateBadge, RankBadge } from "@/components/journals/accreditation-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/dal";
import { ACCREDITATION_STATE_LABEL, type AccreditationState } from "@/lib/constants";
import { formatDate, formatIssnPair, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/utils";

export const metadata: Metadata = { title: "SINTA & Accreditation" };

export default async function AccreditationPage({ searchParams }: PageProps<"/app/accreditation">) {
  await requireUser();
  const q = firstParam((await searchParams).cek)?.trim().slice(0, 200) ?? "";
  const supabase = await createClient();
  const [{ data: stats }, { data: docs }, lookup] = await Promise.all([
    supabase.rpc("public_landing_stats"),
    supabase
      .from("accreditation_documents")
      .select("id, decree_number, decree_date, title, issuing_authority, published_at, accreditation_document_journals(count)")
      .eq("status", "published")
      .order("decree_date", { ascending: false, nullsFirst: false })
      .limit(50),
    q ? supabase.rpc("search_journals", { p_query: q, p_limit: 10, p_sort: "relevance" }) : Promise.resolve({ data: null }),
  ]);
  const s = (stats ?? {}) as { journals_total?: number; journals_accredited?: number; by_rank?: Record<string, number>; last_published_at?: string | null };
  const byRank = s.by_rank ?? {};
  const max = Math.max(1, ...Object.values(byRank).map(Number));

  return (
    <div>
      <PageHeader
        eyebrow="SINTA & Accreditation"
        title="Status akreditasi jurnal"
        description="Status di PAMONGSCOPE berasal dari SK akreditasi resmi yang diunggah dan diverifikasi administrator. AI hanya membantu membaca dokumen; status tidak pernah ditetapkan dari tebakan AI."
      />

      <section aria-labelledby="check-h" className="mb-8 rounded-lg border border-line bg-white p-6 shadow-card">
        <h2 id="check-h" className="text-lg font-semibold">Cek status jurnal</h2>
        <form method="get" role="search" className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="cek" className="sr-only">Nama jurnal atau ISSN</label>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <input id="cek" name="cek" type="search" defaultValue={q} placeholder="Nama jurnal atau ISSN, mis. 2049-3630" className="h-11 w-full rounded-md border border-line-strong bg-white pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-navy-700" />
          </div>
          <Button type="submit">Cek</Button>
        </form>
        {q ? (
          lookup.data && lookup.data.length ? (
            <ul className="mt-4 divide-y divide-line">
              {lookup.data.map((j) => (
                <li key={j.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/journals/${j.id}`} className="font-medium text-navy-900 hover:underline">{j.name}</Link>
                    <p className="text-xs text-ink-muted tabular">{formatIssnPair(j.print_issn, j.online_issn)}</p>
                    <p className="text-xs text-ink-muted">{ACCREDITATION_STATE_LABEL[(j.accreditation_state ?? "none") as AccreditationState]}{j.decree_number ? ` · SK ${j.decree_number}` : ""}{j.effective_end ? ` · s.d. ${formatDate(j.effective_end)}` : ""}</p>
                  </div>
                  <span className="flex gap-1.5">
                    <RankBadge rank={j.rank} muted={j.accreditation_state === "period_ended"} />
                    <AccreditationStateBadge state={j.accreditation_state} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink-muted">
              Tidak ditemukan di database PAMONGSCOPE. Ini tidak berarti jurnal tersebut tidak terakreditasi; periksa langsung di portal SINTA resmi.
            </p>
          )
        ) : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <section aria-labelledby="dist-h" className="rounded-lg border border-line bg-white p-6 shadow-card">
          <h2 id="dist-h" className="text-lg font-semibold">Sebaran peringkat</h2>
          <p className="mt-1 text-xs text-ink-muted">
            {formatNumber(s.journals_accredited ?? 0)} dari {formatNumber(s.journals_total ?? 0)} jurnal aktif memiliki SK terverifikasi yang masih berlaku.
          </p>
          <ul className="mt-4 space-y-2.5">
            {[1, 2, 3, 4, 5, 6].map((r) => {
              const n = Number(byRank[String(r)] ?? 0);
              return (
                <li key={r}>
                  <Link href={`/app/journals?sinta=${r}`} className="group grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-3 text-sm">
                    <RankBadge rank={r} />
                    <span className="h-2 overflow-hidden rounded-full bg-navy-100" aria-hidden="true">
                      <span className="block h-full rounded-full bg-navy-700 transition-colors duration-150 group-hover:bg-gold-600" style={{ width: `${(n / max) * 100}%` }} />
                    </span>
                    <span className="text-right font-semibold tabular">{formatNumber(n)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-6 space-y-2 border-t border-line pt-4 text-xs text-ink-muted">
            <p><strong className="text-navy-900">Terverifikasi</strong> — SK resmi memuat jurnal ini dan periodenya masih berlaku.</p>
            <p><strong className="text-navy-900">Periode berakhir</strong> — SK terakhir di database sudah lewat masa berlakunya.</p>
            <p><strong className="text-navy-900">Perlu pemeriksaan</strong> — dua SK berlaku memuat peringkat berbeda; peringkat disembunyikan sampai diverifikasi.</p>
            <p><strong className="text-navy-900">Belum terverifikasi</strong> — belum ada SK terverifikasi di database.</p>
          </div>
        </section>

        <section aria-labelledby="docs-h" className="min-w-0">
          <h2 id="docs-h" className="mb-3 text-lg font-semibold">SK akreditasi yang diterbitkan</h2>
          {docs && docs.length ? (
            <Table caption="Daftar SK akreditasi yang diterbitkan">
              <THead>
                <TR><TH>Nomor SK</TH><TH>Tanggal</TH><TH className="text-right">Jurnal</TH><TH><span className="sr-only">Dokumen</span></TH></TR>
              </THead>
              <TBody>
                {docs.map((d) => {
                  const count = (d.accreditation_document_journals as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
                  return (
                    <TR key={d.id}>
                      <TD className="min-w-56">
                        <p className="font-medium wrap-anywhere">{d.decree_number ?? "—"}</p>
                        <p className="text-xs text-ink-muted">{d.issuing_authority ?? d.title}</p>
                      </TD>
                      <TD className="whitespace-nowrap text-xs">{formatDate(d.decree_date)}</TD>
                      <TD className="text-right tabular">{count}</TD>
                      <TD>
                        <a href={`/api/documents/${d.id}/file`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 underline">
                          <FileText className="size-4" aria-hidden="true" /> PDF
                        </a>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          ) : (
            <EmptyState icon={BadgeCheck} title="Belum ada SK yang diterbitkan" description="SK muncul di sini setelah administrator memverifikasi dan menerapkan hasil ekstraksinya." />
          )}
          {s.last_published_at ? <p className="mt-3 text-xs text-ink-muted">Pembaruan data terakhir: {formatDate(s.last_published_at)}</p> : null}
        </section>
      </div>
    </div>
  );
}
