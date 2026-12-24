import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { AccreditationStateBadge, RankBadge } from "@/components/journals/accreditation-badges";
import { CompareJournalButton, SaveJournalButton } from "@/components/journals/journal-actions";
import { JournalLogo } from "@/components/journals/journal-logo";
import { Badge } from "@/components/ui/badge";
import { INDEXING_LABEL } from "@/lib/constants";
import { formatApc, formatDate, formatIssnPair } from "@/lib/format";

export type JournalSearchRow = {
  id: string;
  name: string;
  print_issn: string | null;
  online_issn: string | null;
  publisher: string | null;
  institution: string | null;
  website_url: string | null;
  logo_url: string | null;
  apc_status: string;
  apc_amount: number | null;
  apc_currency: string;
  publication_frequency: string | null;
  indexing: string[];
  has_scope: boolean;
  scope_excerpt: string | null;
  accreditation_state: string;
  rank: number | null;
  decree_number: string | null;
  effective_end: string | null;
  categories: unknown;
};

export function categoryList(raw: unknown): { id: string; name: string; slug: string }[] {
  return Array.isArray(raw) ? (raw as { id: string; name: string; slug: string }[]) : [];
}

export function JournalCard({ j, saved, inCompare }: { j: JournalSearchRow; saved: boolean; inCompare: boolean }) {
  const cats = categoryList(j.categories);
  return (
    <article className="flex h-full flex-col rounded-lg border border-line bg-white p-5 shadow-card transition-shadow duration-150 hover:shadow-raised">
      <div className="flex items-start gap-3">
        <JournalLogo name={j.name} url={j.logo_url} />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold leading-snug">
            <Link href={`/app/journals/${j.id}`} className="text-navy-900 hover:underline">{j.name}</Link>
          </h3>
          <p className="mt-0.5 truncate text-xs text-ink-muted">{j.publisher ?? j.institution ?? "Penerbit belum tercatat"}</p>
          <p className="text-xs text-ink-muted tabular">{formatIssnPair(j.print_issn, j.online_issn)}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <RankBadge rank={j.rank} muted={j.accreditation_state === "period_ended"} />
        <AccreditationStateBadge state={j.accreditation_state} />
      </div>
      {j.decree_number ? (
        <p className="mt-1.5 text-xs text-ink-muted wrap-anywhere">
          SK {j.decree_number}
          {j.effective_end ? ` · berlaku s.d. ${formatDate(j.effective_end)}` : ""}
        </p>
      ) : null}

      <p className="mt-3 line-clamp-3 text-sm text-ink-muted">
        {j.scope_excerpt ?? <span className="italic">Focus & Scope belum tersedia di database.</span>}
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <dt className="text-ink-muted">APC</dt>
        <dd className="text-right font-medium">{formatApc(j.apc_status, j.apc_amount, j.apc_currency)}</dd>
        <dt className="text-ink-muted">Terbit</dt>
        <dd className="truncate text-right font-medium">{j.publication_frequency ?? "—"}</dd>
      </dl>

      {cats.length || j.indexing.length ? (
        <ul className="mt-3 flex flex-wrap gap-1" aria-label="Kategori dan indeksasi">
          {cats.slice(0, 2).map((c) => (
            <li key={c.id}><Badge tone="neutral">{c.name}</Badge></li>
          ))}
          {j.indexing.filter((i) => i !== "sinta").slice(0, 3).map((i) => (
            <li key={i}><Badge tone="outline">{INDEXING_LABEL[i] ?? i}</Badge></li>
          ))}
        </ul>
      ) : null}

      <div className="mt-auto flex items-center gap-1 border-t border-line pt-3">
        <SaveJournalButton journalId={j.id} initialSaved={saved} compact />
        <CompareJournalButton journalId={j.id} initialInCompare={inCompare} compact />
        {j.website_url ? (
          <a
            href={j.website_url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Buka situs ${j.name} (tab baru)`}
            className="inline-flex size-9 items-center justify-center rounded-md text-navy-700 transition-colors duration-150 hover:bg-navy-50"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
          </a>
        ) : null}
        <Link href={`/app/journals/${j.id}`} className="ml-auto text-sm font-medium text-navy-700 underline-offset-4 hover:underline">
          Detail
        </Link>
      </div>
    </article>
  );
}
