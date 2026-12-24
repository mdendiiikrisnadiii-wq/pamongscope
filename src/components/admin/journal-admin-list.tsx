import Link from "next/link";
import { CircleAlert, Copy, Database, Plus, Search } from "lucide-react";

import { AccreditationStateBadge, RankBadge } from "@/components/journals/accreditation-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Pagination, buildHref } from "@/components/layout/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { formatDate, formatIssnPair, formatNumber } from "@/lib/format";
import { JOURNAL_ISSUES, isJournalIssue } from "@/lib/journal-issues";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/utils";

const PAGE_SIZE = 25;
const STATUS_LABEL: Record<string, string> = { active: "Aktif", inactive: "Nonaktif", merged: "Digabung" };

export async function JournalAdminList({
  basePath,
  eyebrow,
  title,
  description,
  defaultIssue,
  issueOptions,
  searchParams,
}: {
  basePath: string;
  eyebrow: string;
  title: string;
  description: string;
  defaultIssue?: string;
  issueOptions: (keyof typeof JOURNAL_ISSUES)[];
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const q = firstParam(searchParams.q)?.trim().slice(0, 120) ?? "";
  const statusParam = firstParam(searchParams.status) ?? "";
  const status = statusParam in STATUS_LABEL ? statusParam : "";
  const issueParam = firstParam(searchParams.masalah) ?? defaultIssue ?? "";
  const issue = isJournalIssue(issueParam) ? issueParam : "";
  const rankParam = Number(firstParam(searchParams.sinta));
  const rank = rankParam >= 1 && rankParam <= 6 ? rankParam : null;
  const page = Math.max(1, Number(firstParam(searchParams.page)) || 1);

  const supabase = await createClient();
  const [{ data: rows, error }, { data: counts }] = await Promise.all([
    supabase.rpc("admin_list_journals", {
      p_query: q || undefined,
      p_status: status || undefined,
      p_issue: issue || undefined,
      p_rank: rank ?? undefined,
      p_sort: "name_asc",
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
    supabase.rpc("admin_journal_issue_counts"),
  ]);
  const issueCounts = (counts ?? {}) as Record<string, number>;
  const total = Number(rows?.[0]?.total_count ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const masalahParam = issue === defaultIssue ? "" : issue || (defaultIssue ? "semua" : "");
  const params = { q, status, masalah: masalahParam, sinta: rank ?? "" };
  const filtered = Boolean(q || status || (issue && issue !== defaultIssue) || rank);

  return (
    <div>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href="/admin/journals/duplicates"><Copy aria-hidden="true" /> Cek duplikasi</Link>
            </Button>
            <Button asChild variant="gold">
              <Link href="/admin/journals/new"><Plus aria-hidden="true" /> Tambah jurnal</Link>
            </Button>
          </>
        }
      />

      <section aria-label="Ringkasan kualitas data" className="mb-5 flex flex-wrap gap-2">
        {issueOptions.map((key) => {
          const active = issue === key;
          const n = issueCounts[key] ?? 0;
          return (
            <Link
              key={key}
              href={buildHref(basePath, { ...params, masalah: active ? (defaultIssue ? "semua" : "") : key })}
              aria-current={active ? "true" : undefined}
              title={JOURNAL_ISSUES[key].hint}
              className={
                active
                  ? "inline-flex items-center gap-1.5 rounded-md border border-navy-900 bg-navy-900 px-3 py-1.5 text-xs font-medium text-white"
                  : "inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-white px-3 py-1.5 text-xs font-medium text-navy-900 transition-colors duration-150 hover:border-navy-700"
              }
            >
              {n > 0 ? <CircleAlert className="size-3.5" aria-hidden="true" /> : null}
              {JOURNAL_ISSUES[key].label}
              <span className="tabular opacity-80">{formatNumber(n)}</span>
            </Link>
          );
        })}
      </section>

      <form method="get" role="search" className="mb-5 grid gap-2 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end">
        {masalahParam ? <input type="hidden" name="masalah" value={masalahParam} /> : null}
        <div>
          <label htmlFor="jq" className="mb-1 block text-xs font-medium text-ink-muted">Cari</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <input
              id="jq"
              name="q"
              defaultValue={q}
              type="search"
              placeholder="Nama, nama lama, ISSN, penerbit"
              className="h-10 w-full rounded-md border border-line-strong bg-white pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-navy-700"
            />
          </div>
        </div>
        <div>
          <label htmlFor="jstatus" className="mb-1 block text-xs font-medium text-ink-muted">Status jurnal</label>
          <NativeSelect id="jstatus" name="status" defaultValue={status}>
            <option value="">Aktif & nonaktif</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
            <option value="merged">Digabung</option>
          </NativeSelect>
        </div>
        <div>
          <label htmlFor="jsinta" className="mb-1 block text-xs font-medium text-ink-muted">Peringkat</label>
          <NativeSelect id="jsinta" name="sinta" defaultValue={rank ? String(rank) : ""}>
            <option value="">Semua</option>
            {[1, 2, 3, 4, 5, 6].map((r) => (
              <option key={r} value={r}>SINTA {r}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">Terapkan</Button>
          {filtered ? <Button asChild variant="ghost"><Link href={basePath}>Reset</Link></Button> : null}
        </div>
      </form>

      {error ? <Alert tone="danger" title="Daftar jurnal gagal dimuat">{error.message}</Alert> : null}

      {rows && rows.length > 0 ? (
        <>
          <p className="mb-2 text-sm text-ink-muted" aria-live="polite">
            {formatNumber(total)} jurnal{issue ? ` · ${JOURNAL_ISSUES[issue].label.toLowerCase()}` : ""}
          </p>
          <Table caption={title}>
            <THead>
              <TR>
                <TH>Jurnal</TH>
                <TH>ISSN</TH>
                <TH>Akreditasi</TH>
                <TH>Kelengkapan data</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((j) => (
                <TR key={j.id}>
                  <TD className="min-w-64">
                    <Link href={`/admin/journals/${j.id}`} className="font-medium text-navy-900 hover:underline">{j.name}</Link>
                    <p className="text-xs text-ink-muted">{j.publisher ?? "Penerbit belum diisi"}</p>
                  </TD>
                  <TD className="whitespace-nowrap text-xs tabular">{formatIssnPair(j.print_issn, j.online_issn)}</TD>
                  <TD className="min-w-44">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <RankBadge rank={j.rank} muted={j.accreditation_state === "period_ended"} />
                      <AccreditationStateBadge state={j.accreditation_state} />
                    </div>
                    {j.effective_end ? <p className="mt-1 text-xs text-ink-muted">s.d. {formatDate(j.effective_end)}</p> : null}
                    {Number(j.pending_count) > 0 ? <p className="mt-1 text-xs text-warning-700">{j.pending_count} menunggu verifikasi</p> : null}
                  </TD>
                  <TD className="min-w-52">
                    <ul className="flex flex-wrap gap-1">
                      <li><Badge tone={j.has_scope ? (j.scope_verified ? "success" : "neutral") : "warning"}>{j.has_scope ? (j.scope_verified ? "Scope ✓" : "Scope belum diverifikasi") : "Tanpa scope"}</Badge></li>
                      <li><Badge tone={j.metadata_verified ? "success" : "neutral"}>{j.metadata_verified ? "Metadata ✓" : "Metadata belum diverifikasi"}</Badge></li>
                      {Number(j.category_count) === 0 ? <li><Badge tone="warning">Tanpa kategori</Badge></li> : null}
                    </ul>
                  </TD>
                  <TD>
                    <Badge tone={j.status === "active" ? "navy" : "outline"}>{STATUS_LABEL[j.status] ?? j.status}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <Pagination page={page} totalPages={totalPages} hrefFor={(p) => buildHref(basePath, { ...params, page: p })} />
        </>
      ) : (
        <EmptyState
          icon={Database}
          title={filtered ? "Tidak ada jurnal yang cocok" : "Database jurnal masih kosong"}
          description={
            filtered
              ? "Ubah kata kunci atau filter."
              : "Jurnal masuk ke database melalui SK akreditasi yang sudah diverifikasi, atau ditambahkan manual oleh administrator."
          }
          action={
            filtered ? (
              <Button asChild variant="secondary"><Link href={basePath}>Hapus filter</Link></Button>
            ) : (
              <span className="flex flex-wrap justify-center gap-2">
                <Button asChild><Link href="/admin/documents/upload">Unggah SK pertama</Link></Button>
                <Button asChild variant="secondary"><Link href="/admin/journals/new">Tambah manual</Link></Button>
              </span>
            )
          }
        />
      )}
    </div>
  );
}

