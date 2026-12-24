import Link from "next/link";

import { Button } from "@/components/ui/button";

/** Prev/next pagination for server-rendered lists. `hrefFor` builds the URL for a page number. */
export function Pagination({ page, totalPages, hrefFor }: { page: number; totalPages: number; hrefFor: (page: number) => string }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Halaman" className="mt-4 flex items-center justify-between gap-3 text-sm">
      <span className="text-ink-muted">
        Halaman <span className="tabular">{page}</span> dari <span className="tabular">{totalPages}</span>
      </span>
      <span className="flex gap-2">
        {page > 1 ? (
          <Button asChild variant="secondary" size="sm">
            <Link href={hrefFor(page - 1)} rel="prev">Sebelumnya</Link>
          </Button>
        ) : null}
        {page < totalPages ? (
          <Button asChild variant="secondary" size="sm">
            <Link href={hrefFor(page + 1)} rel="next">Berikutnya</Link>
          </Button>
        ) : null}
      </span>
    </nav>
  );
}

export function buildHref(base: string, params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "" || (k === "page" && Number(v) <= 1)) continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `${base}?${s}` : base;
}
