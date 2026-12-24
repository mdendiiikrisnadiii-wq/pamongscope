import type { Metadata } from "next";
import Link from "next/link";
import { Compass, LayoutGrid, List, Search, SlidersHorizontal } from "lucide-react";

import { AccreditationStateBadge, RankBadge } from "@/components/journals/accreditation-badges";
import { CompareJournalButton, SaveJournalButton } from "@/components/journals/journal-actions";
import { JournalCard, type JournalSearchRow, categoryList } from "@/components/journals/journal-card";
import { PageHeader } from "@/components/layout/page-header";
import { Pagination } from "@/components/layout/pagination";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/dal";
import { APC_BUCKETS, INDEXING_OPTIONS, SORT_OPTIONS } from "@/lib/constants";
import { formatApc, formatDate, formatIssnPair, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { firstParam, listParam } from "@/lib/utils";

export const metadata: Metadata = { title: "Journal Explorer" };

const PAGE_SIZE = 18;
const STATUS_OPTIONS = [
  { value: "unverified", label: "Belum terverifikasi" },
  { value: "period_ended", label: "Periode SK berakhir" },
  { value: "conflict", label: "Perlu pemeriksaan" },
] as const;

function CheckGroup({
  legend,
  name,
  options,
  selected,
}: {
  legend: string;
  name: string;
  options: readonly { value: string; label: string }[];
  selected: string[];
}) {
  return (
    <div className="border-t border-line pt-4 first:border-t-0 first:pt-0">
    <fieldset>
      <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{legend}</legend>
      <div className="space-y-1.5">
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name={name}
              value={o.value}
              defaultChecked={selected.includes(o.value)}
              className="size-4 rounded-sm border-line-strong accent-navy-900"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
    </div>
  );
}

export default async function ExplorerPage({ searchParams }: PageProps<"/app/journals">) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = firstParam(sp.q)?.trim().slice(0, 200) ?? "";
  const ranks = listParam(sp.sinta).map(Number).filter((r) => r >= 1 && r <= 6);
  const states = listParam(sp.status).filter((s) => STATUS_OPTIONS.some((o) => o.value === s));
  const apc = listParam(sp.apc).filter((a) => APC_BUCKETS.some((b) => b.value === a));
  const indexing = listParam(sp.indeks).filter((i) => INDEXING_OPTIONS.some((o) => o.value === i));
  const catSlugs = listParam(sp.kategori);
  const sortParam = firstParam(sp.urut) ?? "";
  const sort = SORT_OPTIONS.some((o) => o.value === sortParam) ? sortParam : q ? "relevance" : "rank_best";
  const view = firstParam(sp.tampilan) === "tabel" ? "tabel" : "kartu";
  const page = Math.max(1, Number(firstParam(sp.page)) || 1);

  const supabase = await createClient();
  const { data: categories } = await supabase.from("journal_categories").select("id, name, slug").eq("is_active", true).order("sort_order");
  const catIds = (categories ?? []).filter((c) => catSlugs.includes(c.slug)).map((c) => c.id);
  // "Belum terverifikasi" covers journals without any verified accreditation as well.
  const stateFilter = states.flatMap((s) => (s === "unverified" ? ["unverified", "none"] : [s]));

  const [{ data: rows, error }, { data: savedRows }, { data: compare }] = await Promise.all([
    supabase.rpc("search_journals", {
      p_query: q || undefined,
      p_ranks: ranks.length ? ranks : undefined,
      p_states: stateFilter.length ? stateFilter : undefined,
      p_apc: apc.length ? apc : undefined,
      p_indexing: indexing.length ? indexing : undefined,
      p_category_ids: catSlugs.length ? (catIds.length ? catIds : ["00000000-0000-0000-0000-000000000000"]) : undefined,
      p_sort: sort,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
    supabase.from("saved_journals").select("journal_id").eq("user_id", user.id),
    supabase.from("comparison_sessions").select("journal_ids").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle(),
  ]);
  const saved = new Set((savedRows ?? []).map((s) => s.journal_id));
  const compareIds = new Set(compare?.journal_ids ?? []);
  const total = Number(rows?.[0]?.total_count ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeFilters = ranks.length + states.length + apc.length + indexing.length + catSlugs.length;

  const hrefFor = (overrides: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    ranks.forEach((r) => p.append("sinta", String(r)));
    states.forEach((s) => p.append("status", s));
    apc.forEach((a) => p.append("apc", a));
    indexing.forEach((i) => p.append("indeks", i));
    catSlugs.forEach((c) => p.append("kategori", c));
    if (sortParam) p.set("urut", sortParam);
    if (view === "tabel") p.set("tampilan", "tabel");
    for (const [k, v] of Object.entries(overrides)) {
      if (v === null || v === "" || (k === "page" && Number(v) <= 1)) p.delete(k);
      else p.set(k, String(v));
    }
    const s = p.toString();
    return `/app/journals${s ? `?${s}` : ""}`;
  };

  const filters = (
    <form method="get" className="space-y-4" aria-label="Filter jurnal">
      {q ? <input type="hidden" name="q" value={q} /> : null}
      {sortParam ? <input type="hidden" name="urut" value={sortParam} /> : null}
      {view === "tabel" ? <input type="hidden" name="tampilan" value="tabel" /> : null}
      <CheckGroup legend="Peringkat SINTA" name="sinta" options={[1, 2, 3, 4, 5, 6].map((r) => ({ value: String(r), label: `SINTA ${r}` }))} selected={ranks.map(String)} />
      <CheckGroup legend="Status data" name="status" options={STATUS_OPTIONS} selected={states} />
      <CheckGroup legend="Biaya publikasi (APC)" name="apc" options={APC_BUCKETS} selected={apc} />
      <CheckGroup legend="Indeksasi" name="indeks" options={INDEXING_OPTIONS.filter((o) => o.value !== "other")} selected={indexing} />
      <CheckGroup legend="Bidang ilmu" name="kategori" options={(categories ?? []).map((c) => ({ value: c.slug, label: c.name }))} selected={catSlugs} />
      <div className="flex gap-2 border-t border-line pt-4">
        <Button type="submit" className="flex-1">Terapkan filter</Button>
        {activeFilters ? (
          <Button asChild variant="ghost"><Link href={q ? `/app/journals?q=${encodeURIComponent(q)}` : "/app/journals"}>Reset</Link></Button>
        ) : null}
      </div>
    </form>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Journal Explorer"
        title="Jelajahi jurnal"
        description="Hanya jurnal di database internal PAMONGSCOPE. Peringkat SINTA ditampilkan hanya bila bersumber dari SK yang sudah diverifikasi administrator."
      />

      <form method="get" role="search" className="mb-6 flex flex-col gap-2 sm:flex-row">
        {ranks.map((r) => <input key={`s${r}`} type="hidden" name="sinta" value={r} />)}
        {states.map((s) => <input key={`st${s}`} type="hidden" name="status" value={s} />)}
        {apc.map((a) => <input key={`a${a}`} type="hidden" name="apc" value={a} />)}
        {indexing.map((i) => <input key={`i${i}`} type="hidden" name="indeks" value={i} />)}
        {catSlugs.map((c) => <input key={`c${c}`} type="hidden" name="kategori" value={c} />)}
        <label htmlFor="explorer-q" className="sr-only">Cari jurnal</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            id="explorer-q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Nama jurnal, ISSN, penerbit, bidang atau topik"
            className="h-12 w-full rounded-md border border-line-strong bg-white pl-11 pr-3 text-base shadow-card focus-visible:outline-2 focus-visible:outline-navy-700"
          />
        </div>
        <Button type="submit" size="lg">Cari</Button>
      </form>

      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside>
          <details className="rounded-lg border border-line bg-white p-4 lg:hidden">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <SlidersHorizontal className="size-4" aria-hidden="true" /> Filter{activeFilters ? ` (${activeFilters})` : ""}
            </summary>
            <div className="mt-4">{filters}</div>
          </details>
          <div className="sticky top-6 hidden rounded-lg border border-line bg-white p-4 lg:block">{filters}</div>
        </aside>

        <section aria-labelledby="results-title" className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 id="results-title" className="mr-auto text-sm text-ink-muted" aria-live="polite">
              <span className="font-semibold text-navy-900 tabular">{formatNumber(total)}</span> jurnal
              {q ? <> untuk &ldquo;{q}&rdquo;</> : null}
            </h2>
            <form method="get" className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {q ? <input type="hidden" name="q" value={q} /> : null}
              {ranks.map((r) => <input key={`s${r}`} type="hidden" name="sinta" value={r} />)}
              {states.map((s) => <input key={`st${s}`} type="hidden" name="status" value={s} />)}
              {apc.map((a) => <input key={`a${a}`} type="hidden" name="apc" value={a} />)}
              {indexing.map((i) => <input key={`i${i}`} type="hidden" name="indeks" value={i} />)}
              {catSlugs.map((c) => <input key={`c${c}`} type="hidden" name="kategori" value={c} />)}
              {view === "tabel" ? <input type="hidden" name="tampilan" value="tabel" /> : null}
              <label htmlFor="urut" className="text-xs text-ink-muted">Urutkan</label>
              <NativeSelect id="urut" name="urut" defaultValue={sort} className="h-9 min-w-0 flex-1 sm:w-auto sm:flex-none">
                {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </NativeSelect>
              <Button type="submit" variant="secondary" size="sm">Urutkan</Button>
            </form>
            <div className="flex rounded-md border border-line-strong bg-white p-0.5" role="group" aria-label="Tampilan hasil">
              <Link
                href={hrefFor({ tampilan: null })}
                aria-current={view === "kartu" ? "true" : undefined}
                aria-label="Tampilan kartu"
                className={view === "kartu" ? "rounded-sm bg-navy-900 p-1.5 text-white" : "rounded-sm p-1.5 text-navy-700 hover:bg-navy-50"}
              >
                <LayoutGrid className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href={hrefFor({ tampilan: "tabel" })}
                aria-current={view === "tabel" ? "true" : undefined}
                aria-label="Tampilan tabel"
                className={view === "tabel" ? "rounded-sm bg-navy-900 p-1.5 text-white" : "rounded-sm p-1.5 text-navy-700 hover:bg-navy-50"}
              >
                <List className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {sort.startsWith("rank") ? (
            <p className="mb-4 text-xs text-ink-muted">
              Urutan peringkat hanya memudahkan penelusuran. Jurnal dengan peringkat tertinggi belum tentu paling sesuai untuk artikel Anda.
            </p>
          ) : null}

          {error ? <Alert tone="danger" title="Pencarian gagal">{error.message}</Alert> : null}

          {rows && rows.length > 0 ? (
            view === "kartu" ? (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                {rows.map((j) => (
                  <li key={j.id}>
                    <JournalCard j={j as JournalSearchRow} saved={saved.has(j.id)} inCompare={compareIds.has(j.id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <Table caption="Hasil pencarian jurnal">
                <THead>
                  <TR>
                    <TH>Jurnal</TH>
                    <TH>Akreditasi</TH>
                    <TH>Bidang</TH>
                    <TH>APC</TH>
                    <TH><span className="sr-only">Tindakan</span></TH>
                  </TR>
                </THead>
                <TBody>
                  {rows.map((j) => (
                    <TR key={j.id}>
                      <TD className="min-w-64">
                        <Link href={`/app/journals/${j.id}`} className="font-medium text-navy-900 hover:underline">{j.name}</Link>
                        <p className="text-xs text-ink-muted tabular">{formatIssnPair(j.print_issn, j.online_issn)}</p>
                      </TD>
                      <TD className="min-w-44">
                        <div className="flex flex-wrap gap-1">
                          <RankBadge rank={j.rank} muted={j.accreditation_state === "period_ended"} />
                          <AccreditationStateBadge state={j.accreditation_state} />
                        </div>
                        {j.effective_end ? <p className="mt-1 text-xs text-ink-muted">s.d. {formatDate(j.effective_end)}</p> : null}
                      </TD>
                      <TD className="min-w-36 text-xs">{categoryList(j.categories).map((c) => c.name).slice(0, 2).join(", ") || "—"}</TD>
                      <TD className="whitespace-nowrap text-xs">{formatApc(j.apc_status, j.apc_amount, j.apc_currency)}</TD>
                      <TD className="whitespace-nowrap">
                        <SaveJournalButton journalId={j.id} initialSaved={saved.has(j.id)} compact />
                        <CompareJournalButton journalId={j.id} initialInCompare={compareIds.has(j.id)} compact />
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )
          ) : (
            <EmptyState
              icon={Compass}
              title={q || activeFilters ? "Tidak ada jurnal yang cocok" : "Database jurnal masih kosong"}
              description={
                q || activeFilters
                  ? "Coba kata kunci lain, periksa ejaan ISSN, atau kurangi filter."
                  : "Administrator belum menerbitkan data jurnal. Data akan muncul setelah SK akreditasi diverifikasi."
              }
              action={q || activeFilters ? <Button asChild variant="secondary"><Link href="/app/journals">Hapus pencarian & filter</Link></Button> : undefined}
            />
          )}
          <Pagination page={page} totalPages={totalPages} hrefFor={(p) => hrefFor({ page: p })} />
        </section>
      </div>
    </div>
  );
}
