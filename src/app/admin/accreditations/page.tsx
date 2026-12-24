import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Pagination, buildHref } from "@/components/layout/pagination";
import { RankBadge } from "@/components/journals/accreditation-badges";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { ACCREDITATION_STATUS_LABEL, VERIFICATION_STATUS_LABEL } from "@/lib/constants";
import { formatDate, formatIssnPair, formatNumber, formatVolumeRange } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { firstParam, isUuid } from "@/lib/utils";

import { AccreditationStatusControl } from "../journals/[id]/accreditation-status-control";

export const metadata: Metadata = { title: "Accreditation Management" };

const PAGE_SIZE = 30;

export default async function AccreditationsPage({ searchParams }: PageProps<"/admin/accreditations">) {
  await requireAdmin();
  const sp = await searchParams;
  const rank = Number(firstParam(sp.sinta));
  const status = firstParam(sp.status) ?? "";
  const verification = firstParam(sp.verifikasi) ?? "";
  const doc = firstParam(sp.dokumen) ?? "";
  const period = firstParam(sp.periode) ?? "";
  const page = Math.max(1, Number(firstParam(sp.page)) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("journal_accreditations")
    .select(
      "id, rank, decree_number, decree_date, volume, issue, end_volume, end_issue, start_year, end_year, effective_start, effective_end, accreditation_status, verification_status, source_page, journal_id, accreditation_document_id, journals(name, print_issn, online_issn), accreditation_documents(internal_number)",
      { count: "exact" },
    )
    .order("decree_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (rank >= 1 && rank <= 6) query = query.eq("rank", rank);
  if (status in ACCREDITATION_STATUS_LABEL) query = query.eq("accreditation_status", status as "valid");
  if (verification in VERIFICATION_STATUS_LABEL) query = query.eq("verification_status", verification as "verified");
  if (isUuid(doc)) query = query.eq("accreditation_document_id", doc);
  const today = new Date().toISOString().slice(0, 10);
  if (period === "berlaku") query = query.gte("effective_end", today);
  if (period === "berakhir") query = query.lt("effective_end", today);

  const [{ data: rows, count, error }, { data: docs }] = await Promise.all([
    query,
    supabase.from("accreditation_documents").select("id, internal_number, decree_number").eq("status", "published").order("decree_date", { ascending: false }).limit(200),
  ]);
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const params = { sinta: rank >= 1 && rank <= 6 ? rank : "", status, verifikasi: verification, dokumen: doc, periode: period };
  const filtered = Object.values(params).some(Boolean);

  return (
    <div>
      <PageHeader
        eyebrow="Accreditation Management"
        title="Data akreditasi"
        description="Setiap baris berasal dari SK yang diterapkan setelah diverifikasi. Peringkat tidak dapat diketik manual; koreksi peringkat dilakukan melalui dokumen SK. Status dapat diubah dengan dasar tertulis."
      />
      <form method="get" className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end">
        <div>
          <label htmlFor="a-sinta" className="mb-1 block text-xs font-medium text-ink-muted">Peringkat</label>
          <NativeSelect id="a-sinta" name="sinta" defaultValue={String(params.sinta)}>
            <option value="">Semua</option>
            {[1, 2, 3, 4, 5, 6].map((r) => <option key={r} value={r}>SINTA {r}</option>)}
          </NativeSelect>
        </div>
        <div>
          <label htmlFor="a-status" className="mb-1 block text-xs font-medium text-ink-muted">Status</label>
          <NativeSelect id="a-status" name="status" defaultValue={status}>
            <option value="">Semua</option>
            {Object.entries(ACCREDITATION_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </div>
        <div>
          <label htmlFor="a-ver" className="mb-1 block text-xs font-medium text-ink-muted">Verifikasi</label>
          <NativeSelect id="a-ver" name="verifikasi" defaultValue={verification}>
            <option value="">Semua</option>
            {Object.entries(VERIFICATION_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </div>
        <div>
          <label htmlFor="a-per" className="mb-1 block text-xs font-medium text-ink-muted">Masa berlaku</label>
          <NativeSelect id="a-per" name="periode" defaultValue={period}>
            <option value="">Semua</option>
            <option value="berlaku">Masih berlaku</option>
            <option value="berakhir">Sudah berakhir</option>
          </NativeSelect>
        </div>
        <div>
          <label htmlFor="a-doc" className="mb-1 block text-xs font-medium text-ink-muted">Dokumen SK</label>
          <NativeSelect id="a-doc" name="dokumen" defaultValue={doc}>
            <option value="">Semua dokumen</option>
            {(docs ?? []).map((d) => <option key={d.id} value={d.id}>{d.decree_number ?? d.internal_number}</option>)}
          </NativeSelect>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">Terapkan</Button>
          {filtered ? <Button asChild variant="ghost"><Link href="/admin/accreditations">Reset</Link></Button> : null}
        </div>
      </form>
      {error ? <Alert tone="danger" title="Gagal memuat data akreditasi">{error.message}</Alert> : null}
      {rows && rows.length > 0 ? (
        <>
          <p className="mb-2 text-sm text-ink-muted" aria-live="polite">{formatNumber(count)} catatan akreditasi</p>
          <Table caption="Data akreditasi jurnal">
            <THead>
              <TR>
                <TH>Jurnal</TH>
                <TH>Peringkat</TH>
                <TH>SK</TH>
                <TH>Periode</TH>
                <TH>Status</TH>
                <TH><span className="sr-only">Tindakan</span></TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((a) => {
                const j = Array.isArray(a.journals) ? a.journals[0] : a.journals;
                const d = Array.isArray(a.accreditation_documents) ? a.accreditation_documents[0] : a.accreditation_documents;
                return (
                  <TR key={a.id}>
                    <TD className="min-w-56">
                      <Link href={`/admin/journals/${a.journal_id}`} className="font-medium text-navy-900 hover:underline">{j?.name}</Link>
                      <p className="text-xs text-ink-muted tabular">{formatIssnPair(j?.print_issn, j?.online_issn)}</p>
                    </TD>
                    <TD><RankBadge rank={a.rank} /></TD>
                    <TD className="min-w-44 text-xs">
                      <p className="text-sm wrap-anywhere">{a.decree_number ?? "—"}</p>
                      <p className="text-ink-muted">
                        {formatDate(a.decree_date)} · <Link className="underline" href={`/admin/documents/${a.accreditation_document_id}`}>{d?.internal_number}</Link>
                        {a.source_page ? ` · hal. ${a.source_page}` : ""}
                      </p>
                    </TD>
                    <TD className="min-w-44 text-xs">
                      <p>{formatVolumeRange(a) ?? "—"}</p>
                      <p className="text-ink-muted">{formatDate(a.effective_start)} – {formatDate(a.effective_end)}</p>
                    </TD>
                    <TD className="min-w-32 text-xs">
                      <p>{ACCREDITATION_STATUS_LABEL[a.accreditation_status]}</p>
                      <p className="text-ink-muted">{VERIFICATION_STATUS_LABEL[a.verification_status]}</p>
                    </TD>
                    <TD><AccreditationStatusControl accreditationId={a.id} current={a.accreditation_status} /></TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
          <Pagination page={page} totalPages={totalPages} hrefFor={(p) => buildHref("/admin/accreditations", { ...params, page: p })} />
        </>
      ) : (
        <EmptyState
          icon={BadgeCheck}
          title={filtered ? "Tidak ada data yang cocok" : "Belum ada data akreditasi"}
          description={filtered ? "Ubah filter." : "Data akreditasi terbentuk saat administrator menerapkan hasil ekstraksi SK yang sudah diverifikasi."}
          action={filtered ? undefined : <Button asChild><Link href="/admin/documents/upload">Unggah SK</Link></Button>}
        />
      )}
    </div>
  );
}
