import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, FileText } from "lucide-react";

import { EMPTY_JOURNAL, JournalForm } from "@/components/admin/journal-form";
import { AccreditationStateBadge, RankBadge } from "@/components/journals/accreditation-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { ACCREDITATION_STATUS_LABEL, VERIFICATION_STATUS_LABEL } from "@/lib/constants";
import { formatDate, formatDateTime, formatVolumeRange } from "@/lib/format";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { JournalFormValues } from "@/lib/validation/journal";
import { SOURCE_TYPE_LABEL } from "@/lib/validation/journal";
import { isUuid } from "@/lib/utils";

import { AccreditationStatusControl } from "./accreditation-status-control";
import { JournalStatusControl } from "./journal-status-control";
import { AddSourceButton, RemoveSourceButton } from "./source-manager";

export async function generateMetadata({ params }: PageProps<"/admin/journals/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) return { title: "Jurnal" };
  const supabase = await createClient();
  const { data } = await supabase.from("journals").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Jurnal" };
}

export default async function AdminJournalPage({ params }: PageProps<"/admin/journals/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();

  const [{ data: j }, { data: categories }, { data: rels }, { data: scopes }, { data: sources }, { data: accs }, { data: current }] =
    await Promise.all([
      supabase.from("journals").select("*, journal_metadata(*)").eq("id", id).maybeSingle(),
      supabase.from("journal_categories").select("id, name").order("sort_order"),
      supabase.from("journal_category_relations").select("category_id, is_primary").eq("journal_id", id),
      supabase.from("journal_scopes").select("id, focus_scope, language, source_url, is_current, verified, verified_at, created_at").eq("journal_id", id).order("created_at", { ascending: false }),
      supabase.from("journal_sources").select("id, source_type, url, title, accessed_at, notes, accreditation_document_id, created_at").eq("journal_id", id).order("created_at", { ascending: false }),
      supabase
        .from("journal_accreditations")
        .select("id, rank, decree_number, decree_date, volume, issue, end_volume, end_issue, start_year, end_year, effective_start, effective_end, accreditation_status, verification_status, source_page, notes, verified_at, accreditation_document_id, accreditation_documents(internal_number, title, status)")
        .eq("journal_id", id)
        .order("effective_start", { ascending: false, nullsFirst: false }),
      supabase.from("journal_current_accreditation").select("*").eq("journal_id", id).maybeSingle(),
    ]);
  if (!j) notFound();

  const m = (Array.isArray(j.journal_metadata) ? j.journal_metadata[0] : j.journal_metadata) as Tables<"journal_metadata"> | null;
  const currentScope = scopes?.find((s) => s.is_current);
  const mergedInto = j.merged_into
    ? (await supabase.from("journals").select("id, name").eq("id", j.merged_into).maybeSingle()).data
    : null;

  const initial: JournalFormValues = {
    ...EMPTY_JOURNAL,
    id: j.id,
    name: j.name,
    printIssn: j.print_issn ?? "",
    onlineIssn: j.online_issn ?? "",
    publisher: j.publisher ?? "",
    institution: j.institution ?? "",
    description: j.description ?? "",
    formerNames: (j.former_names ?? []).join("\n"),
    websiteUrl: m?.website_url ?? "",
    submissionUrl: m?.submission_url ?? "",
    authorGuidelinesUrl: m?.author_guidelines_url ?? "",
    templateUrl: m?.template_url ?? "",
    logoUrl: m?.logo_url ?? "",
    editorialEmail: m?.editorial_email ?? "",
    apcStatus: (m?.apc_status ?? "unknown") as JournalFormValues["apcStatus"],
    apcAmount: m?.apc_amount != null ? String(m.apc_amount) : "",
    apcCurrency: m?.apc_currency ?? "IDR",
    apcNotes: m?.apc_notes ?? "",
    publicationFrequency: m?.publication_frequency ?? "",
    issuesPerYear: m?.issues_per_year != null ? String(m.issues_per_year) : "",
    languages: (m?.languages ?? []) as JournalFormValues["languages"],
    indexing: (m?.indexing ?? []) as JournalFormValues["indexing"],
    articleTypes: (m?.article_types ?? []) as JournalFormValues["articleTypes"],
    subjectAreas: (m?.subject_areas ?? []).join(", "),
    keywords: (m?.keywords ?? []).join(", "),
    firstPublishedYear: m?.first_published_year != null ? String(m.first_published_year) : "",
    metadataVerified: m?.metadata_verified ?? false,
    focusScope: currentScope?.focus_scope ?? "",
    scopeLanguage: currentScope?.language ?? "",
    scopeSourceUrl: currentScope?.source_url ?? "",
    scopeVerified: currentScope?.verified ?? false,
    categoryIds: (rels ?? []).map((r) => r.category_id),
    primaryCategoryId: rels?.find((r) => r.is_primary)?.category_id ?? "",
  };

  return (
    <div>
      <PageHeader
        eyebrow="Journal Database Management"
        title={j.name}
        breadcrumbs={[{ label: "Database jurnal", href: "/admin/journals" }]}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <RankBadge rank={current?.rank} muted={current?.state === "period_ended"} />
            <AccreditationStateBadge state={current?.state} />
            <Badge tone={j.status === "active" ? "navy" : "outline"}>
              {j.status === "active" ? "Aktif" : j.status === "inactive" ? "Nonaktif" : "Digabung"}
            </Badge>
          </span>
        }
        actions={
          j.status === "active" ? (
            <Button asChild variant="secondary">
              <Link href={`/app/journals/${j.id}`}><ExternalLink aria-hidden="true" /> Lihat sebagai pengguna</Link>
            </Button>
          ) : null
        }
      />

      {j.status === "merged" ? (
        <Alert tone="warning" title="Jurnal ini sudah digabung" className="mb-6">
          Data dipindahkan ke{" "}
          {mergedInto ? <Link className="font-medium underline" href={`/admin/journals/${mergedInto.id}`}>{mergedInto.name}</Link> : "jurnal lain"}.
          Halaman ini hanya untuk jejak audit.
        </Alert>
      ) : null}
      {j.status === "inactive" ? (
        <Alert tone="warning" title="Jurnal nonaktif" className="mb-6">
          Tidak tampil bagi pengguna. Alasan: {j.deactivation_reason ?? "—"}
        </Alert>
      ) : null}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-10">
          {j.status !== "merged" ? (
            <JournalForm initial={initial} categories={categories ?? []} />
          ) : null}

          <section aria-labelledby="acc-title">
            <h2 id="acc-title" className="text-xl font-semibold">Riwayat akreditasi</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Berasal dari SK yang diterapkan. Riwayat tidak dapat dihapus; status dapat diubah dengan catatan yang tercatat di audit log.
            </p>
            {accs && accs.length > 0 ? (
              <div className="mt-4"><Table caption="Riwayat akreditasi jurnal">
                <THead>
                  <TR>
                    <TH>Peringkat</TH>
                    <TH>SK</TH>
                    <TH>Periode</TH>
                    <TH>Status</TH>
                    <TH><span className="sr-only">Tindakan</span></TH>
                  </TR>
                </THead>
                <TBody>
                  {accs.map((a) => {
                    const doc = Array.isArray(a.accreditation_documents) ? a.accreditation_documents[0] : a.accreditation_documents;
                    return (
                      <TR key={a.id}>
                        <TD><RankBadge rank={a.rank} /></TD>
                        <TD className="min-w-48">
                          <p className="wrap-anywhere">{a.decree_number ?? "—"}</p>
                          <p className="text-xs text-ink-muted">
                            {formatDate(a.decree_date)} ·{" "}
                            <Link href={`/admin/documents/${a.accreditation_document_id}`} className="underline">
                              {doc?.internal_number ?? "dokumen"}
                            </Link>
                            {a.source_page ? ` · hal. ${a.source_page}` : ""}
                          </p>
                        </TD>
                        <TD className="min-w-44 text-xs">
                          <p>{formatVolumeRange(a)}</p>
                          <p className="text-ink-muted">{formatDate(a.effective_start)} – {formatDate(a.effective_end)}</p>
                        </TD>
                        <TD className="min-w-36 text-xs">
                          <p>{ACCREDITATION_STATUS_LABEL[a.accreditation_status] ?? a.accreditation_status}</p>
                          <p className="text-ink-muted">{VERIFICATION_STATUS_LABEL[a.verification_status] ?? a.verification_status}</p>
                        </TD>
                        <TD>
                          <AccreditationStatusControl accreditationId={a.id} current={a.accreditation_status} />
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table></div>
            ) : (
              <p className="mt-4 rounded-md border border-dashed border-line-strong bg-white p-4 text-sm text-ink-muted">
                Belum ada riwayat akreditasi. Peringkat akan muncul setelah SK yang memuat ISSN jurnal ini diterapkan.
              </p>
            )}
          </section>

          {scopes && scopes.length > 1 ? (
            <section aria-labelledby="scope-history">
              <h2 id="scope-history" className="text-xl font-semibold">Versi Focus & Scope</h2>
              <ol className="mt-4 space-y-3">
                {scopes.map((s) => (
                  <li key={s.id} className="rounded-md border border-line bg-white p-4 text-sm">
                    <p className="mb-2 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      {formatDateTime(s.created_at)}
                      {s.is_current ? <Badge tone="navy">Versi aktif</Badge> : <Badge tone="outline">Versi lama</Badge>}
                      {s.verified ? <Badge tone="success">Terverifikasi</Badge> : null}
                    </p>
                    <p className="line-clamp-4 whitespace-pre-line">{s.focus_scope}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>

        <aside className="space-y-6">
          {j.status !== "merged" ? (
            <JournalStatusControl journalId={j.id} status={j.status as "active" | "inactive"} />
          ) : null}

          <section aria-labelledby="src-title" className="rounded-lg border border-line bg-white p-5 shadow-card">
            <h2 id="src-title" className="text-lg font-semibold">Sumber informasi</h2>
            <p className="mt-1 text-xs text-ink-muted">Ditampilkan kepada pengguna pada bagian &ldquo;Sumber data&rdquo;.</p>
            <ul className="mt-4 space-y-3">
              {(sources ?? []).map((s) => (
                <li key={s.id} className="flex items-start gap-2 text-sm">
                  <FileText className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{SOURCE_TYPE_LABEL[s.source_type] ?? s.source_type}</p>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-navy-700 underline">{s.title ?? s.url}</a>
                    ) : (
                      <p className="text-xs text-ink-muted">{s.title}</p>
                    )}
                    {s.accessed_at ? <p className="text-xs text-ink-muted">Diakses {formatDate(s.accessed_at)}</p> : null}
                  </div>
                  {s.source_type !== "sk_document" ? <RemoveSourceButton sourceId={s.id} journalId={j.id} /> : null}
                </li>
              ))}
              {(sources ?? []).length === 0 ? <li className="text-sm text-ink-muted">Belum ada sumber.</li> : null}
            </ul>
            {j.status !== "merged" ? <AddSourceButton journalId={j.id} /> : null}
          </section>

          <section className="rounded-lg border border-line bg-white p-5 text-xs text-ink-muted shadow-card">
            <p>Dibuat {formatDateTime(j.created_at)}</p>
            <p>Diperbarui {formatDateTime(j.updated_at)}</p>
            {m?.metadata_verified_at ? <p>Metadata diverifikasi {formatDateTime(m.metadata_verified_at)}</p> : null}
            <Link href={`/admin/audit?tabel=journals&id=${j.id}`} className="mt-2 inline-block font-medium text-navy-700 underline">Lihat audit log jurnal ini</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
