"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { ChevronLeft, ChevronRight, ExternalLink, Link2, Loader2, Search, Unlink, XCircle } from "lucide-react";
import { toast } from "sonner";

import { FlagBadge, ReviewStatusBadge } from "@/components/admin/status-badges";
import { RankBadge } from "@/components/journals/accreditation-badges";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, formatPeriod } from "@/lib/format";

import { getPageText, reviewRecords, searchJournalsForMatch, setManualMatch, updateRecord } from "../../actions";
import type { ReviewRecord } from "./review-table";

interface FormValues {
  journalName: string;
  printIssn: string;
  onlineIssn: string;
  publisher: string;
  rank: string;
  volume: string;
  issue: string;
  startYear: string;
  endVolume: string;
  endIssue: string;
  endYear: string;
  effectiveStart: string;
  effectiveEnd: string;
  accreditationNote: string;
  sourcePage: string;
  nameResolution: "keep_existing" | "use_document";
  supersedePrevious: boolean;
}

function toForm(r: ReviewRecord): FormValues {
  return {
    journalName: r.journal_name ?? "",
    printIssn: r.print_issn ?? "",
    onlineIssn: r.online_issn ?? "",
    publisher: r.publisher ?? "",
    rank: r.rank ? String(r.rank) : "",
    volume: r.volume ?? "",
    issue: r.issue ?? "",
    startYear: r.start_year ? String(r.start_year) : "",
    endVolume: r.end_volume ?? "",
    endIssue: r.end_issue ?? "",
    endYear: r.end_year ? String(r.end_year) : "",
    effectiveStart: r.effective_start ?? "",
    effectiveEnd: r.effective_end ?? "",
    accreditationNote: r.accreditation_note ?? "",
    sourcePage: r.source_page ? String(r.source_page) : "",
    nameResolution: r.name_resolution,
    supersedePrevious: r.supersede_previous,
  };
}

interface Comparison {
  journal_name?: string;
  former_names?: string[];
  print_issn?: string | null;
  online_issn?: string | null;
  publisher?: string | null;
  current_state?: string | null;
  current_rank?: number | null;
  current_decree_number?: string | null;
  current_effective_start?: string | null;
  current_effective_end?: string | null;
  overlapping?: { rank: number; decree_number: string | null; effective_start: string | null; effective_end: string | null }[];
  name_similarity?: number;
}

type MatchCandidate = { id: string; name: string; print_issn: string | null; online_issn: string | null; publisher: string | null; status: string };

export function RecordDialog({
  documentId,
  record,
  pageCount,
  onClose,
  onNavigate,
  hasPrev,
  hasNext,
}: {
  documentId: string;
  record: ReviewRecord;
  pageCount: number | null;
  onClose: () => void;
  onNavigate: (dir: -1 | 1) => void;
  hasPrev: boolean;
  hasNext: boolean;
}) {
  const router = useRouter();
  const isParser = record.extraction_source === "parser";
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [page, setPage] = React.useState<number>(record.source_page ?? 1);
  const [pageText, setPageText] = React.useState<{ text: string; needsOcr: boolean } | null>(null);
  const [pageTextError, setPageTextError] = React.useState<string | null>(null);
  const [matchQuery, setMatchQuery] = React.useState(record.print_issn ?? record.online_issn ?? record.journal_name ?? "");
  const [candidates, setCandidates] = React.useState<MatchCandidate[] | null>(null);
  const form = useForm<FormValues>({ defaultValues: toForm(record) });
  const errors = form.formState.errors;
  const applied = record.review_status === "applied";
  const comparison = record.comparison as Comparison | null;

  React.useEffect(() => {
    let cancelled = false;
    getPageText(documentId, page).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setPageText(res.data ?? null);
        setPageTextError(null);
      } else {
        setPageText(null);
        setPageTextError(res.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [documentId, page]);

  function save(approve: boolean) {
    return form.handleSubmit((v) => {
      setServerError(null);
      startTransition(async () => {
        const res = await updateRecord({
          recordId: record.id,
          journalName: v.journalName,
          printIssn: v.printIssn,
          onlineIssn: v.onlineIssn,
          publisher: v.publisher,
          rank: v.rank,
          volume: v.volume,
          issue: v.issue,
          startYear: v.startYear,
          endVolume: v.endVolume,
          endIssue: v.endIssue,
          endYear: v.endYear,
          effectiveStart: v.effectiveStart,
          effectiveEnd: v.effectiveEnd,
          accreditationNote: v.accreditationNote,
          sourcePage: v.sourcePage,
          nameResolution: v.nameResolution,
          supersedePrevious: v.supersedePrevious,
          approve,
        });
        if (!res.ok) {
          setServerError(res.error);
          Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof FormValues, { message: m }));
          return;
        }
        if (approve && !res.data?.approved) toast.warning(res.message ?? "Disimpan, belum disetujui.");
        else toast.success(res.message ?? "Tersimpan.");
        router.refresh();
        if (res.data?.approved && hasNext) onNavigate(1);
      });
    })();
  }

  function decide(decision: "approved" | "rejected" | "pending") {
    startTransition(async () => {
      const res = await reviewRecords({ documentId, recordIds: [record.id], decision });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Tersimpan.");
      router.refresh();
    });
  }

  async function findCandidates(e: React.FormEvent) {
    e.preventDefault();
    const res = await searchJournalsForMatch(matchQuery);
    if (res.ok) setCandidates(res.data ?? []);
    else toast.error(res.error);
  }

  function match(journalId: string | null) {
    startTransition(async () => {
      const res = await setManualMatch(record.id, journalId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Tersimpan.");
      setCandidates(null);
      router.refresh();
    });
  }

  const pdfSrc = `/api/documents/${documentId}/file?page=${page}`;
  const showNameChoice = Boolean(record.matched_journal_id && comparison?.journal_name && comparison.journal_name !== record.journal_name);
  const showSupersede = record.flags.includes("conflicts_existing") || Boolean(comparison?.overlapping?.length);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={record.journal_name ?? "Baris tanpa nama jurnal"}
        description={`Halaman ${record.source_page ?? "?"} · baris ${record.row_number ?? "?"} · ${
          isParser ? "dibaca langsung dari teks PDF (tanpa AI)" : `keyakinan AI ${record.confidence != null ? Math.round(record.confidence * 100) + "%" : "—"}`
        }`}
        className="max-w-6xl"
      >
        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {/* Evidence */}
          <div className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <Button type="button" size="icon" variant="ghost" aria-label="Halaman sebelumnya" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  <ChevronLeft aria-hidden="true" />
                </Button>
                <span className="tabular text-sm">Halaman {page}{pageCount ? ` / ${pageCount}` : ""}</span>
                <Button type="button" size="icon" variant="ghost" aria-label="Halaman berikutnya" disabled={pageCount != null && page >= pageCount} onClick={() => setPage((p) => p + 1)}>
                  <ChevronRight aria-hidden="true" />
                </Button>
              </div>
              <a href={pdfSrc} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm text-navy-800 underline-offset-4 hover:underline">
                Buka di tab baru <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            </div>
            <Tabs defaultValue="pdf">
              <TabsList>
                <TabsTrigger value="pdf">Pratinjau PDF</TabsTrigger>
                <TabsTrigger value="text">Teks halaman</TabsTrigger>
                <TabsTrigger value="evidence">{isParser ? "Bukti teks" : "Bukti AI"}</TabsTrigger>
              </TabsList>
              <TabsContent value="pdf">
                <iframe
                  key={page}
                  src={pdfSrc}
                  title={`Pratinjau PDF halaman ${page}`}
                  className="h-[60vh] w-full rounded-md border border-line bg-paper"
                />
                <p className="mt-1 text-xs text-ink-muted">Bila pratinjau tidak tampil di browser Anda, gunakan &ldquo;Buka di tab baru&rdquo;.</p>
              </TabsContent>
              <TabsContent value="text">
                {pageTextError ? <Alert tone="warning">{pageTextError}</Alert> : null}
                {pageText?.needsOcr ? (
                  <Alert tone="info" title="Halaman hasil pindai">Halaman ini dibaca dengan OCR oleh AI; teks digital tidak tersedia.</Alert>
                ) : null}
                <pre className="mt-2 h-[60vh] overflow-auto whitespace-pre-wrap rounded-md border border-line bg-paper p-3 text-xs leading-relaxed">
                  {pageText?.text || "—"}
                </pre>
              </TabsContent>
              <TabsContent value="evidence">
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-xs font-medium text-ink-muted">
                      {isParser ? "Isi sel baris, disalin dari lapisan teks PDF (NO | nama | ISSN | penerbit | peringkat)" : "Teks baris yang dibaca AI"}
                    </p>
                    <blockquote className="mt-1 rounded-md border-l-4 border-gold-500 bg-gold-100/40 px-3 py-2 font-mono text-xs">
                      {record.evidence_text ?? "—"}
                    </blockquote>
                  </div>
                  {record.previous_rank ? (
                    <p className="text-xs">
                      Peringkat sebelumnya menurut SK: <span className="font-semibold">Peringkat {record.previous_rank}</span>
                    </p>
                  ) : null}
                  {record.field_confidence && Object.keys(record.field_confidence).length > 0 ? (
                    <dl className="grid grid-cols-2 gap-2 text-xs">
                      {Object.entries(record.field_confidence).map(([k, v]) => (
                        <div key={k} className="flex justify-between rounded-sm bg-paper px-2 py-1">
                          <dt>{{ journal_name: "Nama", issn: "ISSN", rank: "Peringkat", period: "Periode" }[k] ?? k}</dt>
                          <dd className={`tabular ${v < 0.7 ? "font-semibold text-warning-700" : ""}`}>{Math.round(v * 100)}%</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {record.is_edited && record.original_values ? (
                    <details className="rounded-md border border-line px-3 py-2">
                      <summary className="cursor-pointer text-xs font-medium">{isParser ? "Nilai asli dari teks PDF (sebelum diedit)" : "Nilai asli hasil AI (sebelum diedit)"}</summary>
                      <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-1 text-xs">
                        {Object.entries(record.original_values).map(([k, v]) => (
                          <React.Fragment key={k}>
                            <dt className="text-ink-muted">{k}</dt>
                            <dd>{v == null ? "—" : String(v)}</dd>
                          </React.Fragment>
                        ))}
                      </dl>
                    </details>
                  ) : null}
                </div>
              </TabsContent>
            </Tabs>
          </div>

          {/* Decision */}
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <ReviewStatusBadge status={record.review_status} />
              {record.reviewer_note ? <span className="text-xs text-ink-muted">Catatan: {record.reviewer_note}</span> : null}
            </div>
            {record.flags.length > 0 ? (
              <ul className="flex flex-col gap-1.5">
                {record.flags.map((f) => (
                  <li key={f}><FlagBadge flag={f} showHint /></li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-success-700">Tidak ada tanda peringatan.</p>
            )}

            {comparison ? (
              <div className="rounded-md border border-line bg-paper p-3 text-sm">
                <p className="font-medium text-navy-900">Jurnal terdaftar yang cocok {record.match_method === "manual" ? "(dipilih manual)" : `(via ${record.match_method === "print_issn" ? "p-ISSN" : "e-ISSN"})`}</p>
                <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-y-1 text-xs">
                  <dt className="text-ink-muted">Nama</dt><dd>{comparison.journal_name}</dd>
                  {comparison.former_names?.length ? (<><dt className="text-ink-muted">Nama lama</dt><dd>{comparison.former_names.join("; ")}</dd></>) : null}
                  <dt className="text-ink-muted">ISSN</dt><dd className="tabular">p: {comparison.print_issn ?? "—"} · e: {comparison.online_issn ?? "—"}</dd>
                  <dt className="text-ink-muted">Peringkat kini</dt>
                  <dd>{comparison.current_rank ? <RankBadge rank={comparison.current_rank} /> : "—"} {comparison.current_decree_number ? `· ${comparison.current_decree_number}` : ""}</dd>
                  <dt className="text-ink-muted">Masa berlaku</dt><dd>{formatPeriod(comparison.current_effective_start ?? null, comparison.current_effective_end ?? null)}</dd>
                </dl>
                {comparison.overlapping?.length ? (
                  <div className="mt-2">
                    <p className="text-xs font-medium text-warning-700">Periode tumpang tindih dengan SK lain:</p>
                    <ul className="mt-1 list-disc pl-5 text-xs">
                      {comparison.overlapping.map((o, i) => (
                        <li key={i}>SINTA {o.rank} · {o.decree_number ?? "—"} · {formatDate(o.effective_start)} – {formatDate(o.effective_end)}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}

            {serverError ? <Alert tone="danger" title="Belum tersimpan">{serverError}</Alert> : null}

            <form onSubmit={(e) => e.preventDefault()} noValidate>
              <fieldset disabled={applied || pending} className="space-y-3">
                <Field id="r-journalName" label="Nama jurnal" required error={errors.journalName?.message}>
                  <Input {...form.register("journalName")} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field id="r-printIssn" label="p-ISSN" error={errors.printIssn?.message}>
                    <Input inputMode="numeric" placeholder="1234-5678" {...form.register("printIssn")} />
                  </Field>
                  <Field id="r-onlineIssn" label="e-ISSN" error={errors.onlineIssn?.message}>
                    <Input inputMode="numeric" placeholder="1234-5678" {...form.register("onlineIssn")} />
                  </Field>
                </div>
                <div className="grid grid-cols-[1fr_8rem] gap-3">
                  <Field id="r-publisher" label="Penerbit" error={errors.publisher?.message}>
                    <Input {...form.register("publisher")} />
                  </Field>
                  <Field id="r-rank" label="Peringkat" required error={errors.rank?.message}>
                    <NativeSelect {...form.register("rank")}>
                      <option value="">Pilih</option>
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>SINTA {n}</option>
                      ))}
                    </NativeSelect>
                  </Field>
                </div>
                <fieldset className="rounded-md border border-line p-3">
                  <legend className="px-1 text-xs font-medium text-ink-muted">Periode akreditasi</legend>
                  <div className="grid grid-cols-3 gap-2">
                    <Field id="r-volume" label="Vol. awal"><Input {...form.register("volume")} /></Field>
                    <Field id="r-issue" label="No. awal"><Input {...form.register("issue")} /></Field>
                    <Field id="r-startYear" label="Tahun awal" error={errors.startYear?.message}><Input inputMode="numeric" {...form.register("startYear")} /></Field>
                    <Field id="r-endVolume" label="Vol. akhir"><Input {...form.register("endVolume")} /></Field>
                    <Field id="r-endIssue" label="No. akhir"><Input {...form.register("endIssue")} /></Field>
                    <Field id="r-endYear" label="Tahun akhir" error={errors.endYear?.message}><Input inputMode="numeric" {...form.register("endYear")} /></Field>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Field id="r-effectiveStart" label="Berlaku mulai" description="Kosongkan: 1 Jan tahun awal." error={errors.effectiveStart?.message}>
                      <Input type="date" {...form.register("effectiveStart")} />
                    </Field>
                    <Field id="r-effectiveEnd" label="Berlaku sampai" description="Kosongkan: 31 Des tahun akhir." error={errors.effectiveEnd?.message}>
                      <Input type="date" {...form.register("effectiveEnd")} />
                    </Field>
                  </div>
                </fieldset>
                <div className="grid grid-cols-[1fr_7rem] gap-3">
                  <Field id="r-accreditationNote" label="Catatan baris"><Textarea rows={2} {...form.register("accreditationNote")} /></Field>
                  <Field id="r-sourcePage" label="Halaman" error={errors.sourcePage?.message}><Input inputMode="numeric" {...form.register("sourcePage")} /></Field>
                </div>

                {showNameChoice ? (
                  <fieldset className="rounded-md border border-warning-700/30 bg-warning-50 p-3 text-sm">
                    <legend className="px-1 text-xs font-medium text-warning-700">Nama berbeda dengan jurnal terdaftar</legend>
                    <label className="flex items-start gap-2">
                      <input type="radio" value="keep_existing" {...form.register("nameResolution")} className="mt-1 accent-navy-800" />
                      <span>Pertahankan nama terdaftar: <strong>{comparison?.journal_name}</strong></span>
                    </label>
                    <label className="mt-1 flex items-start gap-2">
                      <input type="radio" value="use_document" {...form.register("nameResolution")} className="mt-1 accent-navy-800" />
                      <span>Gunakan nama di SK (nama lama disimpan sebagai riwayat nama)</span>
                    </label>
                  </fieldset>
                ) : null}

                {showSupersede ? (
                  <label className="flex items-start gap-2 rounded-md border border-warning-700/30 bg-warning-50 p-3 text-sm">
                    <Checkbox {...form.register("supersedePrevious")} className="mt-0.5" />
                    <span>
                      SK ini menggantikan akreditasi lama yang periodenya tumpang tindih. Akreditasi lama ditandai &ldquo;digantikan&rdquo;, tidak dihapus.
                      <span className="block text-xs text-ink-muted">Bila tidak dicentang, akreditasi baru disimpan dengan status &ldquo;dalam pemeriksaan&rdquo; sampai konflik diselesaikan.</span>
                    </span>
                  </label>
                ) : null}
              </fieldset>
            </form>

            {!applied ? (
              <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                <Button type="button" onClick={() => save(true)} disabled={pending}>
                  {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Simpan & setujui
                </Button>
                <Button type="button" variant="secondary" onClick={() => save(false)} disabled={pending}>Simpan perubahan</Button>
                {record.review_status !== "approved" && !form.formState.isDirty ? (
                  <Button type="button" variant="secondary" onClick={() => decide("approved")} disabled={pending}>Setujui tanpa perubahan</Button>
                ) : null}
                {record.review_status !== "rejected" ? (
                  <Button type="button" variant="ghost" onClick={() => decide("rejected")} disabled={pending}>
                    <XCircle aria-hidden="true" /> Tolak baris
                  </Button>
                ) : (
                  <Button type="button" variant="ghost" onClick={() => decide("pending")} disabled={pending}>Kembalikan ke antrean</Button>
                )}
              </div>
            ) : (
              <Alert tone="info" title="Sudah diterapkan">Baris ini sudah menjadi data resmi. Koreksi dilakukan melalui Accreditation Management.</Alert>
            )}

            {!applied ? (
              <details className="rounded-md border border-line px-3 py-2 text-sm">
                <summary className="cursor-pointer font-medium text-navy-900">Hubungkan ke jurnal terdaftar secara manual</summary>
                <p className="mt-1 text-xs text-ink-muted">Gunakan bila ISSN di SK berbeda dari data terdaftar tetapi jurnalnya sama. Pencocokan manual tercatat di audit log saat diterapkan.</p>
                <form onSubmit={findCandidates} className="mt-2 flex gap-2">
                  <label htmlFor="match-q" className="sr-only">Cari jurnal</label>
                  <Input id="match-q" value={matchQuery} onChange={(e) => setMatchQuery(e.target.value)} placeholder="Nama atau ISSN" />
                  <Button type="submit" variant="secondary" size="md"><Search aria-hidden="true" /> Cari</Button>
                </form>
                {candidates ? (
                  candidates.length ? (
                    <ul className="mt-2 divide-y divide-line">
                      {candidates.map((c) => (
                        <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{c.name}</span>
                            <span className="tabular text-xs text-ink-muted">p: {c.print_issn ?? "—"} · e: {c.online_issn ?? "—"}{c.status === "inactive" ? " · nonaktif" : ""}</span>
                          </span>
                          <Button size="sm" variant="secondary" onClick={() => match(c.id)} disabled={pending}>
                            <Link2 aria-hidden="true" /> Hubungkan
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-ink-muted">Tidak ada jurnal yang cocok.</p>
                  )
                ) : null}
                {record.match_method === "manual" ? (
                  <Button size="sm" variant="ghost" className="mt-2" onClick={() => match(null)} disabled={pending}>
                    <Unlink aria-hidden="true" /> Hapus pencocokan manual
                  </Button>
                ) : null}
              </details>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-line pt-3">
          <Button type="button" variant="ghost" disabled={!hasPrev} onClick={() => onNavigate(-1)}>
            <ChevronLeft aria-hidden="true" /> Baris sebelumnya
          </Button>
          <Button type="button" variant="ghost" disabled={!hasNext} onClick={() => onNavigate(1)}>
            Baris berikutnya <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
