import type { Metadata } from "next";
import Link from "next/link";
import { FileUp, FileText, Search } from "lucide-react";

import { DocumentStatusBadge } from "@/components/admin/status-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { DOCUMENT_STATUS_LABEL, DOCUMENT_TYPE_LABEL } from "@/lib/constants";
import { formatDate, formatDateTime, formatFileSize, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/utils";

export const metadata: Metadata = { title: "SK Document Management" };

const PAGE_SIZE = 25;

export default async function DocumentsPage({ searchParams }: PageProps<"/admin/documents">) {
  await requireAdmin();
  const params = await searchParams;
  const q = firstParam(params.q)?.trim().slice(0, 100) ?? "";
  const status = firstParam(params.status) ?? "";
  const page = Math.max(1, Number(firstParam(params.page)) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("accreditation_documents")
    .select(
      "id, internal_number, title, decree_number, decree_date, document_type, status, file_name, file_size, page_count, scanned_page_count, uploaded_at, published_at",
      { count: "exact" },
    )
    .order("uploaded_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status && status in DOCUMENT_STATUS_LABEL) query = query.eq("status", status as "uploaded");
  if (q) {
    const safe = q.replace(/[%,()]/g, " ");
    query = query.or(`title.ilike.%${safe}%,decree_number.ilike.%${safe}%,internal_number.ilike.%${safe}%,file_name.ilike.%${safe}%`);
  }
  const { data: docs, count, error } = await query;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const hrefFor = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (status) sp.set("status", status);
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return `/admin/documents${s ? `?${s}` : ""}`;
  };

  return (
    <div>
      <PageHeader
        eyebrow="SK Document Management"
        title="Dokumen SK akreditasi"
        description="Setiap dokumen adalah sumber resmi. Berkas tidak dapat dihapus; dokumen yang keliru ditolak atau diarsipkan agar jejaknya tetap ada."
        actions={
          <Button asChild variant="gold">
            <Link href="/admin/documents/upload"><FileUp aria-hidden="true" /> Unggah SK</Link>
          </Button>
        }
      />

      <form method="get" role="search" className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="doc-q" className="mb-1 block text-xs font-medium text-ink-muted">Cari</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <input
              id="doc-q"
              name="q"
              defaultValue={q}
              type="search"
              placeholder="Nomor SK, judul, nomor internal, nama berkas"
              className="h-10 w-full rounded-md border border-line-strong bg-white pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-navy-700"
            />
          </div>
        </div>
        <div className="sm:w-56">
          <label htmlFor="doc-status" className="mb-1 block text-xs font-medium text-ink-muted">Status</label>
          <NativeSelect id="doc-status" name="status" defaultValue={status}>
            <option value="">Semua status</option>
            {Object.entries(DOCUMENT_STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">Terapkan</Button>
          {q || status ? (
            <Button asChild variant="ghost"><Link href="/admin/documents">Reset</Link></Button>
          ) : null}
        </div>
      </form>

      {error ? <Alert tone="danger" title="Daftar dokumen gagal dimuat">{error.message}</Alert> : null}

      {docs && docs.length > 0 ? (
        <>
          <p className="mb-2 text-sm text-ink-muted" aria-live="polite">{formatNumber(count)} dokumen</p>
          <Table caption="Daftar dokumen SK akreditasi">
            <THead>
              <TR>
                <TH>Dokumen</TH>
                <TH>Nomor & tanggal SK</TH>
                <TH>Jenis</TH>
                <TH>Berkas</TH>
                <TH>Status</TH>
                <TH>Diunggah</TH>
              </TR>
            </THead>
            <TBody>
              {docs.map((d) => (
                <TR key={d.id}>
                  <TD className="min-w-56">
                    <Link href={`/admin/documents/${d.id}`} className="font-medium text-navy-900 hover:underline">{d.title ?? d.file_name}</Link>
                    <p className="tabular text-xs text-ink-muted">{d.internal_number}</p>
                  </TD>
                  <TD className="min-w-44">
                    <p className="wrap-anywhere">{d.decree_number ?? <span className="text-ink-muted">Belum diisi</span>}</p>
                    <p className="text-xs text-ink-muted">{formatDate(d.decree_date)}</p>
                  </TD>
                  <TD className="min-w-40 text-xs">{DOCUMENT_TYPE_LABEL[d.document_type] ?? d.document_type}</TD>
                  <TD className="text-xs text-ink-muted">
                    {formatFileSize(d.file_size)}
                    <br />
                    {d.page_count ?? "?"} hlm{d.scanned_page_count ? ` · ${d.scanned_page_count} pindaian` : ""}
                  </TD>
                  <TD><DocumentStatusBadge status={d.status} /></TD>
                  <TD className="whitespace-nowrap text-xs text-ink-muted">{formatDateTime(d.uploaded_at)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
          {totalPages > 1 ? (
            <nav aria-label="Halaman" className="mt-4 flex items-center justify-between text-sm">
              <span className="text-ink-muted">Halaman {page} dari {totalPages}</span>
              <span className="flex gap-2">
                {page > 1 ? <Button asChild variant="secondary" size="sm"><Link href={hrefFor(page - 1)}>Sebelumnya</Link></Button> : null}
                {page < totalPages ? <Button asChild variant="secondary" size="sm"><Link href={hrefFor(page + 1)}>Berikutnya</Link></Button> : null}
              </span>
            </nav>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={FileText}
          title={q || status ? "Tidak ada dokumen yang cocok" : "Belum ada dokumen SK"}
          description={
            q || status
              ? "Ubah kata kunci atau status, atau reset filter."
              : "Unggah PDF SK akreditasi jurnal untuk memulai. Data akreditasi hanya dibuat dari dokumen yang sudah Anda verifikasi."
          }
          action={
            q || status ? (
              <Button asChild variant="secondary"><Link href="/admin/documents">Reset filter</Link></Button>
            ) : (
              <Button asChild><Link href="/admin/documents/upload">Unggah SK pertama</Link></Button>
            )
          }
        />
      )}
    </div>
  );
}
