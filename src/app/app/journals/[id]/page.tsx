import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, ExternalLink, FileDown, FileText, Send } from "lucide-react";

import { AccreditationStateBadge, RankBadge } from "@/components/journals/accreditation-badges";
import { CompareJournalButton, SaveJournalButton } from "@/components/journals/journal-actions";
import { JournalLogo } from "@/components/journals/journal-logo";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/dal";
import { ACCREDITATION_STATE_LABEL, ARTICLE_TYPE_LABEL, INDEXING_LABEL, LANGUAGE_LABEL, type AccreditationState } from "@/lib/constants";
import { formatApc, formatDate, formatVolumeRange } from "@/lib/format";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import { SOURCE_TYPE_LABEL } from "@/lib/validation/journal";

export async function generateMetadata({ params }: PageProps<"/app/journals/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) return { title: "Jurnal" };
  const supabase = await createClient();
  const { data } = await supabase.from("journals").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Jurnal" };
}

function ExternalButton({ href, children, primary }: { href: string | null | undefined; children: React.ReactNode; primary?: boolean }) {
  if (!href) {
    return (
      <span className="inline-flex h-10 cursor-not-allowed items-center gap-2 rounded-md border border-dashed border-line-strong px-4 text-sm text-ink-muted" aria-disabled="true">
        {children} <span className="text-xs">(belum tersedia)</span>
      </span>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={
        primary
          ? "inline-flex h-10 items-center gap-2 rounded-md bg-navy-900 px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-800"
          : "inline-flex h-10 items-center gap-2 rounded-md border border-line-strong bg-white px-4 text-sm font-medium text-navy-900 transition-colors duration-150 hover:bg-navy-50"
      }
    >
      {children}
      <span className="sr-only">(tab baru)</span>
    </a>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 border-b border-line py-2.5 text-sm last:border-b-0">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="min-w-0 font-medium text-navy-900">{children}</dd>
    </div>
  );
}

export default async function JournalDetailPage({ params }: PageProps<"/app/journals/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();

  const [{ data: j }, { data: current }, { data: scope }, { data: history }, { data: sources }, { data: cats }, { data: savedRow }, { data: compare }] =
    await Promise.all([
      supabase.from("journals").select("*, journal_metadata(*)").eq("id", id).eq("status", "active").maybeSingle(),
      supabase.from("journal_current_accreditation").select("*").eq("journal_id", id).maybeSingle(),
      supabase.from("journal_scopes").select("focus_scope, language, source_url, verified, verified_at").eq("journal_id", id).eq("is_current", true).maybeSingle(),
      supabase
        .from("journal_accreditations")
        .select("id, rank, decree_number, decree_date, volume, issue, end_volume, end_issue, start_year, end_year, effective_start, effective_end, accreditation_status, verification_status, accreditation_document_id, source_page")
        .eq("journal_id", id)
        .eq("verification_status", "verified")
        .order("effective_start", { ascending: false, nullsFirst: false }),
      supabase.from("journal_sources").select("id, source_type, url, title, accessed_at").eq("journal_id", id).order("created_at"),
      supabase.from("journal_category_relations").select("is_primary, journal_categories(name, slug)").eq("journal_id", id),
      supabase.from("saved_journals").select("journal_id").eq("user_id", user.id).eq("journal_id", id).maybeSingle(),
      supabase.from("comparison_sessions").select("journal_ids").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle(),
    ]);
  if (!j) notFound();
  const m = (Array.isArray(j.journal_metadata) ? j.journal_metadata[0] : j.journal_metadata) as Tables<"journal_metadata"> | null;
  const state = (current?.state ?? "none") as AccreditationState;
  const categories = (cats ?? [])
    .map((c) => ({ primary: c.is_primary, ...(Array.isArray(c.journal_categories) ? c.journal_categories[0] : c.journal_categories) }))
    .filter((c) => c.name);
  const lastVerified = [current?.verified_at, m?.metadata_verified_at, scope?.verified_at].filter(Boolean).sort().at(-1) ?? null;
  const docHref = current?.document_id ? `/api/documents/${current.document_id}/file` : null;

  return (
    <article>
      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-ink-muted">
        <Link href="/app/journals" className="underline-offset-4 hover:underline">Journal Explorer</Link> / <span>{j.name}</span>
      </nav>

      {/* 1. Header */}
      <header className="rounded-lg border border-line bg-white p-6 shadow-card">
        <div className="flex flex-col gap-5 md:flex-row md:items-start">
          <JournalLogo name={j.name} url={m?.logo_url} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold leading-tight md:text-3xl">{j.name}</h1>
            {j.former_names?.length ? <p className="mt-1 text-xs text-ink-muted">Sebelumnya: {j.former_names.join("; ")}</p> : null}
            <p className="mt-2 text-sm text-ink-muted">{[j.publisher, j.institution].filter(Boolean).join(" · ") || "Penerbit belum tercatat"}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <RankBadge rank={current?.rank} muted={state === "period_ended"} className="text-sm" />
              <AccreditationStateBadge state={state} />
              {categories.map((c) => (
                <Link key={c.slug} href={`/app/journals?kategori=${c.slug}`}>
                  <Badge tone={c.primary ? "navy" : "neutral"}>{c.name}</Badge>
                </Link>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
          <ExternalButton href={m?.website_url} primary><ExternalLink className="size-4" aria-hidden="true" /> Visit Journal Website</ExternalButton>
          <ExternalButton href={m?.submission_url}><Send className="size-4" aria-hidden="true" /> Submit Article</ExternalButton>
          {docHref ? (
            <a href={docHref} target="_blank" rel="noopener" className="inline-flex h-10 items-center gap-2 rounded-md border border-line-strong bg-white px-4 text-sm font-medium text-navy-900 transition-colors duration-150 hover:bg-navy-50">
              <FileText className="size-4" aria-hidden="true" /> View Accreditation Document
            </a>
          ) : (
            <span className="inline-flex h-10 items-center gap-2 rounded-md border border-dashed border-line-strong px-4 text-sm text-ink-muted" aria-disabled="true">
              <FileText className="size-4" aria-hidden="true" /> View Accreditation Document <span className="text-xs">(belum ada SK terverifikasi)</span>
            </span>
          )}
          <SaveJournalButton journalId={j.id} initialSaved={Boolean(savedRow)} className="h-10" />
          <CompareJournalButton journalId={j.id} initialInCompare={(compare?.journal_ids ?? []).includes(j.id)} className="h-10" />
        </div>
      </header>

      {state === "conflict" ? (
        <Alert tone="warning" title="Status akreditasi sedang diperiksa" className="mt-6">
          Lebih dari satu SK yang berlaku memuat peringkat berbeda untuk jurnal ini. Peringkat tidak ditampilkan sampai administrator memverifikasi.
        </Alert>
      ) : null}
      {state === "period_ended" ? (
        <Alert tone="warning" title="Periode akreditasi tercatat telah berakhir" className="mt-6">
          Peringkat yang ditampilkan berasal dari SK terakhir di database. Periksa situs SINTA atau jurnal untuk status terbaru sebelum submit.
        </Alert>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          {/* 9. Focus & Scope */}
          <section aria-labelledby="scope-h" className="rounded-lg border border-line bg-white p-6 shadow-card">
            <h2 id="scope-h" className="flex items-center gap-2 text-xl font-semibold"><BookOpen className="size-5 text-gold-600" aria-hidden="true" /> Focus & Scope</h2>
            {scope ? (
              <>
                <p className="mt-3 max-w-prose whitespace-pre-line text-[0.95rem] leading-relaxed text-ink">{scope.focus_scope}</p>
                <p className="mt-3 text-xs text-ink-muted">
                  {scope.verified ? `Diverifikasi dengan situs resmi ${formatDate(scope.verified_at)}.` : "Belum diverifikasi dengan situs resmi."}
                  {scope.source_url ? (
                    <> Sumber: <a href={scope.source_url} target="_blank" rel="noopener noreferrer" className="underline">{new URL(scope.source_url).hostname}</a></>
                  ) : null}
                </p>
              </>
            ) : (
              <p className="mt-3 text-sm text-ink-muted">
                Focus & Scope jurnal ini belum tersedia di database, sehingga AI Journal Matcher tidak memberi skor kesesuaian scope penuh. Periksa langsung di situs jurnal.
              </p>
            )}
            {/* 10. Subject areas */}
            {m?.subject_areas?.length || m?.keywords?.length ? (
              <div className="mt-5 border-t border-line pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Subject areas & kata kunci</h3>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {[...(m?.subject_areas ?? []), ...(m?.keywords ?? [])].slice(0, 24).map((s) => (
                    <li key={s}><Badge tone="outline">{s}</Badge></li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* 7–8, 17. Accreditation */}
          <section aria-labelledby="acc-h" className="rounded-lg border border-line bg-white p-6 shadow-card">
            <h2 id="acc-h" className="text-xl font-semibold">Akreditasi</h2>
            <p className="mt-1 text-sm text-ink-muted">{ACCREDITATION_STATE_LABEL[state]}</p>
            {current?.decree_number ? (
              <dl className="mt-4">
                <Row label="Nomor SK"><span className="wrap-anywhere">{current.decree_number}</span></Row>
                <Row label="Tanggal SK">{formatDate(current.decree_date)}</Row>
                <Row label="Masa berlaku">
                  {formatVolumeRange(current) ?? "—"}
                  <span className="block text-xs font-normal text-ink-muted">
                    {formatDate(current.effective_start)} – {formatDate(current.effective_end)}
                  </span>
                </Row>
                <Row label="Diverifikasi">{formatDate(current.verified_at)}</Row>
              </dl>
            ) : null}
            <h3 className="mt-6 text-sm font-semibold">Riwayat akreditasi</h3>
            {history && history.length > 0 ? (
              <div className="mt-2">
                <Table caption="Riwayat akreditasi">
                  <THead>
                    <TR><TH>Peringkat</TH><TH>SK</TH><TH>Periode</TH></TR>
                  </THead>
                  <TBody>
                    {history.map((h) => (
                      <TR key={h.id}>
                        <TD><RankBadge rank={h.rank} muted={h.accreditation_status !== "valid"} /></TD>
                        <TD className="text-xs">
                          <p className="text-sm wrap-anywhere">{h.decree_number ?? "—"}</p>
                          <p className="text-ink-muted">{formatDate(h.decree_date)}{h.accreditation_status !== "valid" ? " · tidak berlaku" : ""}</p>
                        </TD>
                        <TD className="text-xs">{formatVolumeRange(h) ?? `${formatDate(h.effective_start)} – ${formatDate(h.effective_end)}`}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">Belum ada riwayat akreditasi terverifikasi.</p>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section aria-labelledby="info-h" className="rounded-lg border border-line bg-white p-5 shadow-card">
            <h2 id="info-h" className="text-lg font-semibold">Informasi jurnal</h2>
            <dl className="mt-3">
              <Row label="p-ISSN"><span className="tabular">{j.print_issn ?? "—"}</span></Row>
              <Row label="e-ISSN"><span className="tabular">{j.online_issn ?? "—"}</span></Row>
              <Row label="Penerbit">{j.publisher ?? "—"}</Row>
              <Row label="Website">
                {m?.website_url ? <a href={m.website_url} target="_blank" rel="noopener noreferrer" className="break-all text-navy-700 underline">{new URL(m.website_url).hostname}</a> : "—"}
              </Row>
              <Row label="APC">
                {formatApc(m?.apc_status, m?.apc_amount, m?.apc_currency ?? "IDR")}
                {m?.apc_notes ? <span className="block text-xs font-normal text-ink-muted">{m.apc_notes}</span> : null}
              </Row>
              <Row label="Frekuensi terbit">{m?.publication_frequency ?? (m?.issues_per_year ? `${m.issues_per_year}× per tahun` : "—")}</Row>
              <Row label="Bahasa">{m?.languages?.length ? m.languages.map((l) => LANGUAGE_LABEL[l] ?? l).join(", ") : "—"}</Row>
              <Row label="Indeksasi">{m?.indexing?.length ? m.indexing.map((i) => INDEXING_LABEL[i] ?? i).join(", ") : "—"}</Row>
              <Row label="Jenis artikel">{m?.article_types?.length ? m.article_types.map((t) => ARTICLE_TYPE_LABEL[t] ?? t).join(", ") : "—"}</Row>
            </dl>
          </section>

          <section aria-labelledby="author-h" className="rounded-lg border border-line bg-white p-5 shadow-card">
            <h2 id="author-h" className="text-lg font-semibold">Untuk penulis</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                {m?.author_guidelines_url ? (
                  <a href={m.author_guidelines_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-navy-700 underline"><FileText className="size-4" aria-hidden="true" /> Author Guidelines</a>
                ) : (
                  <span className="text-ink-muted">Author Guidelines belum tercatat</span>
                )}
              </li>
              <li>
                {m?.template_url ? (
                  <a href={m.template_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-navy-700 underline"><FileDown className="size-4" aria-hidden="true" /> Template artikel</a>
                ) : (
                  <span className="text-ink-muted">Template belum tercatat</span>
                )}
              </li>
              <li>
                {m?.submission_url ? (
                  <a href={m.submission_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-navy-700 underline"><Send className="size-4" aria-hidden="true" /> Halaman submission</a>
                ) : (
                  <span className="text-ink-muted">Tautan submission belum tercatat</span>
                )}
              </li>
            </ul>
          </section>

          {/* 18–19. Sources & last verified */}
          <section aria-labelledby="src-h" className="rounded-lg border border-line bg-white p-5 shadow-card">
            <h2 id="src-h" className="text-lg font-semibold">Sumber data</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {(sources ?? []).map((s) => (
                <li key={s.id}>
                  <span className="font-medium">{SOURCE_TYPE_LABEL[s.source_type] ?? s.source_type}</span>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-navy-700 underline">{s.title ?? s.url}</a>
                  ) : s.title ? (
                    <span className="block text-xs text-ink-muted">{s.title}</span>
                  ) : null}
                </li>
              ))}
              {(sources ?? []).length === 0 ? <li className="text-ink-muted">Belum ada sumber tercatat.</li> : null}
            </ul>
            <p className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
              Terakhir diverifikasi: <span className="font-medium text-navy-900">{lastVerified ? formatDate(lastVerified) : "belum pernah"}</span>
            </p>
          </section>
        </aside>
      </div>
    </article>
  );
}
