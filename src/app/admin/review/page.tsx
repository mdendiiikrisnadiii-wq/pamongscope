import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";

import { DocumentStatusBadge } from "@/components/admin/status-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { hasBlockingFlag } from "@/lib/constants";
import { formatDate, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Extraction Review" };

export default async function ReviewQueuePage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data: docs } = await supabase
    .from("accreditation_documents")
    .select("id, internal_number, title, decree_number, decree_date, status, uploaded_at")
    .in("status", ["processing", "extracted", "in_review", "published"])
    .order("uploaded_at", { ascending: false })
    .limit(100);

  const ids = (docs ?? []).map((d) => d.id);
  const { data: records } = ids.length
    ? await supabase
        .from("accreditation_extraction_records")
        .select("document_id, review_status, flags")
        .in("document_id", ids)
        .neq("review_status", "rejected")
        .limit(20000)
    : { data: [] as { document_id: string; review_status: string; flags: string[] }[] };

  const stats = new Map<string, { pending: number; correction: number; approved: number; applied: number; blocked: number }>();
  for (const r of records ?? []) {
    const s = stats.get(r.document_id) ?? { pending: 0, correction: 0, approved: 0, applied: 0, blocked: 0 };
    if (r.review_status === "pending") s.pending++;
    if (r.review_status === "needs_correction") s.correction++;
    if (r.review_status === "approved") s.approved++;
    if (r.review_status === "applied") s.applied++;
    if (r.review_status !== "applied" && hasBlockingFlag(r.flags)) s.blocked++;
    stats.set(r.document_id, s);
  }
  const queue = (docs ?? []).filter((d) => {
    const s = stats.get(d.id);
    return s && s.pending + s.correction + s.approved > 0;
  });

  return (
    <div>
      <PageHeader
        eyebrow="Extraction Review"
        title="Antrean pemeriksaan"
        description="Dokumen dengan baris hasil ekstraksi yang belum selesai diperiksa atau belum diterapkan."
      />
      {queue.length > 0 ? (
        <Table caption="Dokumen menunggu pemeriksaan">
          <THead>
            <TR>
              <TH>Dokumen</TH>
              <TH>Status</TH>
              <TH>Menunggu</TH>
              <TH>Perlu perbaikan</TH>
              <TH>Wajib diperbaiki</TH>
              <TH>Disetujui, belum diterapkan</TH>
              <TH><span className="sr-only">Aksi</span></TH>
            </TR>
          </THead>
          <TBody>
            {queue.map((d) => {
              const s = stats.get(d.id)!;
              return (
                <TR key={d.id}>
                  <TD className="min-w-52">
                    <p className="font-medium text-navy-900 wrap-anywhere">{d.decree_number ?? d.title ?? d.internal_number}</p>
                    <p className="text-xs text-ink-muted">{d.internal_number} · {formatDate(d.decree_date)}</p>
                  </TD>
                  <TD><DocumentStatusBadge status={d.status} /></TD>
                  <TD className="tabular">{formatNumber(s.pending)}</TD>
                  <TD className="tabular">{formatNumber(s.correction)}</TD>
                  <TD className={`tabular ${s.blocked ? "font-semibold text-danger-700" : ""}`}>{formatNumber(s.blocked)}</TD>
                  <TD className="tabular">{formatNumber(s.approved)}</TD>
                  <TD>
                    <Button asChild size="sm"><Link href={`/admin/documents/${d.id}/review`}>Periksa</Link></Button>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      ) : (
        <EmptyState icon={ClipboardCheck} title="Antrean kosong" description="Tidak ada baris ekstraksi yang menunggu pemeriksaan." action={<Button asChild variant="secondary"><Link href="/admin/documents">Buka dokumen SK</Link></Button>} />
      )}
    </div>
  );
}
