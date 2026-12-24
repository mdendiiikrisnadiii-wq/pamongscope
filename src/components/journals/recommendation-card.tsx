import Link from "next/link";
import { CircleAlert, CircleCheck, CircleHelp, CircleMinus, ExternalLink, FileText, Send } from "lucide-react";

import { AccreditationStateBadge, RankBadge } from "@/components/journals/accreditation-badges";
import { CompareJournalButton, SaveJournalButton } from "@/components/journals/journal-actions";
import { JournalLogo } from "@/components/journals/journal-logo";
import { ACCREDITATION_STATE_SHORT, type AccreditationState, LANGUAGE_LABEL, MATCH_CATEGORY_LABEL } from "@/lib/constants";
import { formatApc, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type RecommendationSnapshot = {
  name: string;
  publisher: string | null;
  print_issn: string | null;
  online_issn: string | null;
  logo_url: string | null;
  website_url: string | null;
  submission_url: string | null;
  author_guidelines_url: string | null;
  apc_status: string;
  apc_amount: number | null;
  apc_currency: string;
  publication_frequency: string | null;
  languages: string[];
  categories: string[];
  accreditation: {
    state: string;
    rank: number | null;
    decree_number: string | null;
    decree_date: string | null;
    effective_start: string | null;
    effective_end: string | null;
    verified_at: string | null;
  };
  metadata_verified_at: string | null;
};

export type Recommendation = {
  id: string;
  journal_id: string;
  position: number;
  total_score: number | null;
  match_category: string;
  scope_score: number | null;
  topic_score: number | null;
  methodology_score: number | null;
  keyword_score: number | null;
  subject_score: number | null;
  weights: Record<string, number>;
  explanation: string | null;
  matching_factors: string[];
  mismatch_factors: string[];
  missing_information: string[];
  scope_available: boolean;
  meets_preferences: boolean;
  preference_notes: string[];
  journal_snapshot: RecommendationSnapshot;
};

const COMPONENTS = [
  { key: "scope", label: "Kesesuaian scope" },
  { key: "topic", label: "Kesesuaian topik" },
  { key: "methodology", label: "Metodologi & jenis artikel" },
  { key: "keyword", label: "Kata kunci" },
  { key: "subject", label: "Bidang ilmu" },
] as const;

function ScoreBar({ label, value, weight }: { label: string; value: number | null; weight: number }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-xs">
      <span className="text-ink-muted">
        {label} <span className="text-ink-subtle">· bobot {weight}%</span>
      </span>
      <span className="font-semibold tabular text-navy-900">{value === null ? "Tidak dinilai" : Math.round(value)}</span>
      <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-navy-100" aria-hidden="true">
        <span className="block h-full rounded-full bg-navy-700" style={{ width: `${value ?? 0}%` }} />
      </span>
    </div>
  );
}

function FactorList({ title, items, icon: Icon, tone }: { title: string; items: string[]; icon: typeof CircleCheck; tone: string }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</h4>
      <ul className="mt-1.5 space-y-1.5">
        {items.map((f, i) => (
          <li key={i} className="flex gap-2 text-sm">
            <Icon className={cn("mt-0.5 size-4 shrink-0", tone)} aria-hidden="true" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RecommendationCard({ r, saved, inCompare }: { r: Recommendation; saved: boolean; inCompare: boolean }) {
  const s = r.journal_snapshot;
  const acc = s.accreditation;
  const state = (acc.state ?? "none") as AccreditationState;
  const fit = (key: string) =>
    ({ scope: r.scope_score, topic: r.topic_score, methodology: r.methodology_score, keyword: r.keyword_score, subject: r.subject_score })[key] ?? null;

  return (
    <article className="rounded-lg border border-line bg-white shadow-card" aria-labelledby={`rec-${r.id}`}>
      <div className="flex flex-col gap-5 p-5 md:flex-row md:items-start">
        <span className="font-display text-sm font-semibold text-ink-muted tabular md:w-6">{r.position}.</span>
        <JournalLogo name={s.name} url={s.logo_url} />
        <div className="min-w-0 flex-1">
          <h3 id={`rec-${r.id}`} className="text-lg font-semibold leading-snug">
            <Link href={`/app/journals/${r.journal_id}`} className="text-navy-900 hover:underline">{s.name}</Link>
          </h3>
          <p className="text-xs text-ink-muted">{s.publisher ?? "Penerbit belum tercatat"}{s.categories.length ? ` · ${s.categories.join(", ")}` : ""}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <RankBadge rank={acc.rank} muted={state === "period_ended"} />
            <AccreditationStateBadge state={state} />
          </div>
        </div>
        <div className="shrink-0 rounded-md border border-line bg-paper px-4 py-3 text-center md:w-40">
          <p className="font-display text-3xl font-semibold leading-none text-navy-900 tabular">
            {r.total_score === null ? "—" : Math.round(r.total_score)}
            <span className="text-base text-ink-muted">/100</span>
          </p>
          <p className="mt-1 text-xs font-medium text-navy-700">{MATCH_CATEGORY_LABEL[r.match_category] ?? r.match_category}</p>
          <p className="mt-1 text-[0.7rem] leading-tight text-ink-muted">Skor kesesuaian, bukan peluang diterima</p>
        </div>
      </div>

      {!r.scope_available ? (
        <p className="mx-5 mb-4 flex items-start gap-2 rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-800">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Focus & Scope jurnal belum tersedia di database, sehingga komponen scope tidak dinilai dan skor tidak dapat mencapai nilai penuh.
        </p>
      ) : null}
      {!r.meets_preferences ? (
        <div className="mx-5 mb-4 rounded-md border border-line bg-paper px-3 py-2 text-xs">
          <p className="font-medium text-navy-900">Tidak memenuhi preferensi Anda:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-muted">
            {r.preference_notes.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-6 border-t border-line p-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="space-y-4">
          {r.explanation ? <p className="max-w-prose text-sm leading-relaxed">{r.explanation}</p> : null}
          <FactorList title="Faktor yang sesuai" items={r.matching_factors} icon={CircleCheck} tone="text-success-700" />
          <FactorList title="Faktor yang kurang sesuai" items={r.mismatch_factors} icon={CircleMinus} tone="text-danger-700" />
          <FactorList title="Informasi yang belum tersedia" items={r.missing_information} icon={CircleHelp} tone="text-ink-muted" />
        </div>
        <div className="space-y-3">
          {COMPONENTS.map((c) => (
            <ScoreBar key={c.key} label={c.label} value={fit(c.key)} weight={r.weights[c.key] ?? 0} />
          ))}
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-2 border-t border-line p-5 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="text-ink-muted">Nomor SK</dt><dd className="font-medium wrap-anywhere">{acc.decree_number ?? "—"}</dd></div>
        <div><dt className="text-ink-muted">Periode akreditasi</dt><dd className="font-medium">{acc.effective_start || acc.effective_end ? `${formatDate(acc.effective_start)} – ${formatDate(acc.effective_end)}` : "—"}</dd></div>
        <div><dt className="text-ink-muted">Status verifikasi</dt><dd className="font-medium">{ACCREDITATION_STATE_SHORT[state]}</dd></div>
        <div><dt className="text-ink-muted">Diverifikasi</dt><dd className="font-medium">{formatDate(acc.verified_at ?? s.metadata_verified_at)}</dd></div>
        <div><dt className="text-ink-muted">APC</dt><dd className="font-medium">{formatApc(s.apc_status, s.apc_amount, s.apc_currency)}</dd></div>
        <div><dt className="text-ink-muted">Frekuensi terbit</dt><dd className="font-medium">{s.publication_frequency ?? "—"}</dd></div>
        <div><dt className="text-ink-muted">Bahasa</dt><dd className="font-medium">{s.languages.length ? s.languages.map((l) => LANGUAGE_LABEL[l] ?? l).join(", ") : "—"}</dd></div>
        <div><dt className="text-ink-muted">ISSN</dt><dd className="font-medium tabular">{[s.print_issn, s.online_issn].filter(Boolean).join(" · ") || "—"}</dd></div>
      </dl>

      <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
        {s.website_url ? (
          <a href={s.website_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-700 underline-offset-4 hover:underline">
            <ExternalLink className="size-4" aria-hidden="true" /> Website
          </a>
        ) : null}
        {s.submission_url ? (
          <a href={s.submission_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-700 underline-offset-4 hover:underline">
            <Send className="size-4" aria-hidden="true" /> Submission
          </a>
        ) : null}
        {s.author_guidelines_url ? (
          <a href={s.author_guidelines_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-700 underline-offset-4 hover:underline">
            <FileText className="size-4" aria-hidden="true" /> Author Guidelines
          </a>
        ) : null}
        <span className="ml-auto flex items-center gap-1">
          <SaveJournalButton journalId={r.journal_id} initialSaved={saved} />
          <CompareJournalButton journalId={r.journal_id} initialInCompare={inCompare} />
          <Link href={`/app/journals/${r.journal_id}`} className="ml-1 text-sm font-medium text-navy-700 underline-offset-4 hover:underline">Detail</Link>
        </span>
      </div>
    </article>
  );
}
