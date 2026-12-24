"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, CheckCircle2, ChevronLeft, ChevronRight, Database, Eye, Loader2, RotateCcw, Search, Undo2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { DemoBadge, FlagBadge, ReviewStatusBadge } from "@/components/admin/status-badges";
import { RankBadge } from "@/components/journals/accreditation-badges";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Checkbox, Textarea } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { flagSeverity, hasBlockingFlag, isCleanForBulkApproval } from "@/lib/constants";
import { formatNumber, formatPeriod } from "@/lib/format";
import { cn } from "@/lib/utils";

import { type PublishReport, applyApprovedRecords, approveAllClean, reviewRecords } from "../../actions";
import { RecordDialog } from "./record-dialog";

export interface ReviewRecord {
  id: string;
  chunk_index: number;
  row_number: string | null;
  journal_name: string | null;
  print_issn: string | null;
  online_issn: string | null;
  publisher: string | null;
  rank: number | null;
  previous_rank: number | null;
  extraction_source: string;
  volume: string | null;
  issue: string | null;
  start_year: number | null;
  end_volume: string | null;
  end_issue: string | null;
  end_year: number | null;
  effective_start: string | null;
  effective_end: string | null;
  accreditation_type: string | null;
  accreditation_note: string | null;
  source_page: number | null;
  evidence_text: string | null;
  confidence: number | null;
  field_confidence: Record<string, number> | null;
  flags: string[];
  matched_journal_id: string | null;
  match_method: string | null;
  comparison: Record<string, unknown> | null;
  name_resolution: "keep_existing" | "use_document";
  supersede_previous: boolean;
  review_status: "pending" | "approved" | "rejected" | "needs_correction" | "applied";
  reviewer_note: string | null;
  is_edited: boolean;
  original_values: Record<string, unknown> | null;
  applied_journal_id: string | null;
}

type StatusFilter = "active" | "pending" | "needs_correction" | "approved" | "applied" | "rejected" | "all";

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "active", label: "Perlu tindakan" },
  { key: "pending", label: "Menunggu" },
  { key: "needs_correction", label: "Perlu perbaikan" },
  { key: "approved", label: "Disetujui" },
  { key: "applied", label: "Diterapkan" },
  { key: "rejected", label: "Ditolak" },
  { key: "all", label: "Semua" },
];

function matchesFilter(r: ReviewRecord, f: StatusFilter) {
  if (f === "all") return true;
  if (f === "active") return r.review_status === "pending" || r.review_status === "needs_correction" || r.review_status === "approved";
  return r.review_status === f;
}

const ROWS_PER_PAGE = 100;

function confidenceLabel(c: number | null) {
  if (c == null) return "—";
  return `${Math.round(c * 100)}%`;
}

export function ReviewTable({
  documentId,
  documentReady,
  isDemo,
  pageCount,
  records,
}: {
  documentId: string;
  documentReady: boolean;
  isDemo: boolean;
  pageCount: number | null;
  records: ReviewRecord[];
}) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<StatusFilter>("active");
  const [blockedOnly, setBlockedOnly] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [correctionOpen, setCorrectionOpen] = React.useState(false);
  const [correctionNote, setCorrectionNote] = React.useState("");
  const [report, setReport] = React.useState<PublishReport | null>(null);
  const [tablePage, setTablePage] = React.useState(0);
  const [pending, startTransition] = React.useTransition();

  const counts = React.useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of records) c[r.review_status] = (c[r.review_status] ?? 0) + 1;
    return c;
  }, [records]);

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (!matchesFilter(r, filter)) return false;
      if (blockedOnly && !hasBlockingFlag(r.flags)) return false;
      if (!q) return true;
      return [r.journal_name, r.print_issn, r.online_issn, r.publisher, r.evidence_text]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [records, filter, blockedOnly, query]);

  const tablePages = Math.max(1, Math.ceil(visible.length / ROWS_PER_PAGE));
  const currentPage = Math.min(tablePage, tablePages - 1);
  const pageRows = visible.slice(currentPage * ROWS_PER_PAGE, (currentPage + 1) * ROWS_PER_PAGE);
  const selectable = pageRows.filter((r) => r.review_status !== "applied");
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.id));
  const cleanPending = records.filter((r) => r.review_status === "pending" && isCleanForBulkApproval(r.flags)).length;
  const approvedCount = counts.approved ?? 0;
  const openRecord = records.find((r) => r.id === openId) ?? null;
  const openIndex = openRecord ? visible.findIndex((r) => r.id === openRecord.id) : -1;

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function decide(decision: "approved" | "rejected" | "needs_correction" | "pending", note?: string) {
    const ids = [...selected];
    if (ids.length === 0) {
      toast.error("Pilih minimal satu baris.");
      return;
    }
    startTransition(async () => {
      const res = await reviewRecords({ documentId, recordIds: ids, decision, note: note ?? null });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Tersimpan.");
      setSelected(new Set());
      setCorrectionOpen(false);
      setCorrectionNote("");
      router.refresh();
    });
  }

  function onApproveAllClean() {
    startTransition(async () => {
      const res = await approveAllClean(documentId);
      if (!res.ok) toast.error(res.error);
      else toast.success(res.message ?? "Disetujui.");
      router.refresh();
    });
  }

  async function onApply() {
    const res = await applyApprovedRecords(documentId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? "Diterapkan.");
    setReport(res.data ?? null);
    router.refresh();
  }

  if (records.length === 0) {
    return (
      <EmptyState
        icon={Database}
        title="Belum ada hasil ekstraksi"
        description="Jalankan pemrosesan pada halaman dokumen. Baris jurnal yang terdeteksi akan tampil di sini untuk diperiksa."
      />
    );
  }

  return (
    <div className="space-y-4">
      {isDemo ? (
        <Alert tone="warning" title="Hasil DEMO">
          Baris ini dihasilkan penyedia AI mock untuk pengujian. <DemoBadge /> Jangan terapkan ke database produksi.
        </Alert>
      ) : null}

      <div className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <span><span className="tabular font-semibold">{formatNumber(records.length)}</span> baris terdeteksi</span>
          <span><span className="tabular font-semibold">{formatNumber(counts.approved ?? 0)}</span> disetujui</span>
          <span><span className="tabular font-semibold">{formatNumber(counts.applied ?? 0)}</span> diterapkan</span>
          <span><span className="tabular font-semibold">{formatNumber(records.filter((r) => r.review_status !== "applied" && r.review_status !== "rejected" && hasBlockingFlag(r.flags)).length)}</span> wajib diperbaiki</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <ConfirmDialog
            trigger={
              <Button variant="secondary" disabled={pending || cleanPending === 0}>
                <CheckCheck aria-hidden="true" /> Setujui semua yang valid ({formatNumber(cleanPending)})
              </Button>
            }
            title="Setujui semua baris yang valid?"
            description={`${cleanPending} baris tanpa tanda peringatan akan disetujui. Baris bertanda tetap menunggu pemeriksaan manual. Persetujuan belum mengubah database resmi.`}
            confirmLabel="Setujui"
            onConfirm={onApproveAllClean}
          />
          <ConfirmDialog
            trigger={
              <Button variant="gold" disabled={!documentReady || approvedCount === 0}>
                <Database aria-hidden="true" /> Terapkan {formatNumber(approvedCount)} baris ke database
              </Button>
            }
            title="Terapkan baris yang disetujui?"
            description={
              <div className="space-y-2">
                <p>{approvedCount} baris akan ditulis ke database resmi dalam satu transaksi: jurnal baru dibuat bila belum ada, riwayat akreditasi ditambahkan (tidak ada riwayat yang dihapus), dan dokumen ditandai terbit.</p>
                <p>Baris yang ternyata belum lengkap akan dikembalikan sebagai &ldquo;perlu perbaikan&rdquo;.</p>
                {approvedCount > 500 ? (
                  <p>Untuk ribuan baris, proses ini dapat memakan waktu sekitar satu menit. Biarkan halaman tetap terbuka sampai laporan muncul.</p>
                ) : null}
              </div>
            }
            confirmLabel="Terapkan"
            onConfirm={onApply}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Filter status" className="flex flex-wrap gap-1">
          {FILTERS.map((f) => {
            const n = f.key === "all" ? records.length : f.key === "active" ? (counts.pending ?? 0) + (counts.needs_correction ?? 0) + (counts.approved ?? 0) : counts[f.key] ?? 0;
            return (
              <button
                key={f.key}
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => {
                  setFilter(f.key);
                  setTablePage(0);
                  setSelected(new Set());
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm transition-colors duration-150",
                  filter === f.key ? "bg-navy-900 text-white" : "text-navy-800 hover:bg-navy-50",
                )}
              >
                {f.label} <span className="tabular opacity-75">({n})</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={blockedOnly} onChange={(e) => {
              setBlockedOnly(e.target.checked);
              setTablePage(0);
            }} />
            Hanya yang wajib diperbaiki
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <label htmlFor="review-q" className="sr-only">Cari baris</label>
            <input
              id="review-q"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setTablePage(0);
              }}
              placeholder="Cari nama atau ISSN"
              className="h-9 w-full rounded-md border border-line-strong bg-white pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-navy-700 sm:w-64"
            />
          </div>
        </div>
      </div>

      {selected.size > 0 ? (
        <div className="sticky top-16 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-navy-700 bg-navy-900 px-4 py-2.5 text-sm text-white shadow-raised lg:top-2">
          <span className="mr-2 tabular">{selected.size} baris dipilih</span>
          <Button size="sm" variant="onDark" disabled={pending} onClick={() => decide("approved")}>
            <CheckCircle2 aria-hidden="true" /> Setujui terpilih
          </Button>
          <Button size="sm" variant="onDark" disabled={pending} onClick={() => setCorrectionOpen(true)}>
            <Undo2 aria-hidden="true" /> Kembalikan untuk perbaikan
          </Button>
          <ConfirmDialog
            trigger={<Button size="sm" variant="onDark" disabled={pending}><XCircle aria-hidden="true" /> Tolak terpilih</Button>}
            title={`Tolak ${selected.size} baris?`}
            description="Baris yang ditolak tidak akan diterapkan. Baris tetap tersimpan dan dapat dikembalikan ke antrean."
            confirmLabel="Tolak"
            tone="danger"
            onConfirm={() => decide("rejected")}
          />
          <Button size="sm" variant="onDark" disabled={pending} onClick={() => decide("pending")}>
            <RotateCcw aria-hidden="true" /> Kembalikan ke antrean
          </Button>
          <Button size="sm" variant="onDark" onClick={() => setSelected(new Set())}>Batal pilih</Button>
          {pending ? <Loader2 className="size-4 animate-spin" aria-label="Memproses" /> : null}
        </div>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState icon={Search} title="Tidak ada baris pada filter ini" description="Ubah filter status atau kata kunci." />
      ) : (
        <Table caption="Hasil ekstraksi SK">
          <THead>
            <TR>
              <TH className="w-10">
                <Checkbox
                  aria-label="Pilih semua baris di halaman tabel ini"
                  checked={allSelected}
                  onChange={(e) => setSelected(e.target.checked ? new Set(selectable.map((r) => r.id)) : new Set())}
                />
              </TH>
              <TH className="w-14">Hal.</TH>
              <TH>Nama jurnal</TH>
              <TH>ISSN</TH>
              <TH>Peringkat</TH>
              <TH>Periode</TH>
              <TH>Keyakinan</TH>
              <TH>Tanda</TH>
              <TH>Status</TH>
              <TH className="w-24"><span className="sr-only">Aksi</span></TH>
            </TR>
          </THead>
          <TBody>
            {pageRows.map((r) => {
              const blocked = hasBlockingFlag(r.flags);
              const sortedFlags = [...r.flags].sort((a, b) => "brv".indexOf(flagSeverity(a)[0]) - "brv".indexOf(flagSeverity(b)[0]));
              return (
                <TR key={r.id} className={cn(blocked && r.review_status !== "applied" && r.review_status !== "rejected" && "bg-danger-50/40")}>
                  <TD>
                    <Checkbox
                      aria-label={`Pilih ${r.journal_name ?? "baris tanpa nama"}`}
                      checked={selected.has(r.id)}
                      disabled={r.review_status === "applied"}
                      onChange={() => toggle(r.id)}
                    />
                  </TD>
                  <TD className="tabular text-xs">{r.source_page ?? "—"}</TD>
                  <TD className="min-w-56">
                    <p className="font-medium text-navy-900">{r.journal_name ?? <span className="text-danger-700">Tidak terbaca</span>}</p>
                    {r.publisher ? <p className="text-xs text-ink-muted">{r.publisher}</p> : null}
                    {r.is_edited ? <p className="text-xs text-gold-800">Diedit operator</p> : null}
                  </TD>
                  <TD className="tabular whitespace-nowrap text-xs">
                    <p>p: {r.print_issn ?? "—"}</p>
                    <p>e: {r.online_issn ?? "—"}</p>
                  </TD>
                  <TD>
                    {r.rank ? <RankBadge rank={r.rank} /> : <span className="text-xs text-danger-700">Tidak jelas</span>}
                    {r.previous_rank && r.previous_rank !== r.rank ? (
                      <p className="mt-1 text-xs text-ink-muted">dari Peringkat {r.previous_rank}</p>
                    ) : null}
                  </TD>
                  <TD className="min-w-36 text-xs">
                    {formatPeriod(r.effective_start, r.effective_end)}
                    {r.volume || r.start_year ? (
                      <p className="text-ink-muted">
                        Vol. {r.volume ?? "?"} No. {r.issue ?? "?"} {r.start_year ?? ""}
                        {r.end_year ? ` – Vol. ${r.end_volume ?? "?"} No. ${r.end_issue ?? "?"} ${r.end_year}` : ""}
                      </p>
                    ) : null}
                  </TD>
                  <TD className={cn("tabular text-xs", (r.confidence ?? 1) < 0.7 && "font-semibold text-warning-700")}>
                    {r.extraction_source === "parser" ? <span title="Dibaca langsung dari teks PDF tanpa AI">Salinan teks</span> : confidenceLabel(r.confidence)}
                  </TD>
                  <TD className="min-w-48">
                    <div className="flex flex-wrap gap-1">
                      {sortedFlags.slice(0, 3).map((f) => <FlagBadge key={f} flag={f} />)}
                      {sortedFlags.length > 3 ? <span className="text-xs text-ink-muted">+{sortedFlags.length - 3}</span> : null}
                    </div>
                  </TD>
                  <TD><ReviewStatusBadge status={r.review_status} /></TD>
                  <TD>
                    <Button size="sm" variant="secondary" onClick={() => setOpenId(r.id)} aria-label={`Periksa ${r.journal_name ?? "baris"}`}>
                      <Eye aria-hidden="true" /> Periksa
                    </Button>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      )}
      {visible.length > ROWS_PER_PAGE ? (
        <nav aria-label="Halaman tabel hasil ekstraksi" className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-ink-muted">
            Baris <span className="tabular">{formatNumber(currentPage * ROWS_PER_PAGE + 1)}–{formatNumber(Math.min(visible.length, (currentPage + 1) * ROWS_PER_PAGE))}</span> dari{" "}
            <span className="tabular">{formatNumber(visible.length)}</span>
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={currentPage === 0} onClick={() => setTablePage(currentPage - 1)}>
              <ChevronLeft aria-hidden="true" /> Sebelumnya
            </Button>
            <span className="tabular text-ink-muted">
              {currentPage + 1} / {tablePages}
            </span>
            <Button size="sm" variant="secondary" disabled={currentPage >= tablePages - 1} onClick={() => setTablePage(currentPage + 1)}>
              Berikutnya <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </nav>
      ) : null}

      <Dialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
        <DialogContent title="Kembalikan untuk perbaikan" description="Catatan ini tampil pada setiap baris terpilih.">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              decide("needs_correction", correctionNote);
            }}
          >
            <Field id="correction-note" label="Catatan perbaikan" required>
              <Textarea value={correctionNote} onChange={(e) => setCorrectionNote(e.target.value)} rows={3} maxLength={1000} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setCorrectionOpen(false)}>Batal</Button>
              <Button type="submit" disabled={pending || correctionNote.trim().length < 3}>Kembalikan</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {openRecord ? (
        <RecordDialog
          key={openRecord.id}
          documentId={documentId}
          record={openRecord}
          pageCount={pageCount}
          onClose={() => setOpenId(null)}
          onNavigate={(dir) => {
            const next = visible[openIndex + dir];
            if (next) {
              setOpenId(next.id);
              setTablePage(Math.floor((openIndex + dir) / ROWS_PER_PAGE));
            }
          }}
          hasPrev={openIndex > 0}
          hasNext={openIndex >= 0 && openIndex < visible.length - 1}
        />
      ) : null}

      <Dialog open={report !== null} onOpenChange={(o) => !o && setReport(null)}>
        <DialogContent title="Laporan penerapan" description="Database resmi telah diperbarui. Ringkasan ini juga tersimpan pada dokumen.">
          {report ? (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              {[
                ["Jurnal terdeteksi", report.detected],
                ["Berhasil diverifikasi", report.verified],
                ["Perlu koreksi", report.needs_correction],
                ["Duplikat ditemukan", report.duplicates],
                ["Jurnal baru ditambahkan", report.journals_created],
                ["Riwayat akreditasi diperbarui", report.history_updated],
                ["Diterapkan pada proses ini", report.applied_this_run],
                ["Gagal pada proses ini", report.failed_this_run],
                ["Akreditasi lama digantikan", report.superseded],
              ].map(([label, value]) => (
                <div key={label as string}>
                  <dt className="text-ink-muted">{label}</dt>
                  <dd className="tabular text-lg font-semibold text-navy-900">{formatNumber(value as number)}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
