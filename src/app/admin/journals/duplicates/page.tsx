import type { Metadata } from "next";
import { Copy } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Alert, EmptyState } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/utils";

import { MergePair } from "./merge-pair";

export const metadata: Metadata = { title: "Duplikasi jurnal" };

export default async function DuplicatesPage({ searchParams }: PageProps<"/admin/journals/duplicates">) {
  await requireAdmin();
  const sp = await searchParams;
  const threshold = Math.min(0.95, Math.max(0.5, Number(firstParam(sp.ambang)) || 0.75));
  const supabase = await createClient();
  const { data: pairs, error } = await supabase.rpc("find_duplicate_journal_candidates", { p_threshold: threshold, p_limit: 100 });

  return (
    <div className="max-w-5xl">
      <PageHeader
        eyebrow="Journal Database Management"
        title="Kandidat duplikasi"
        breadcrumbs={[{ label: "Database jurnal", href: "/admin/journals" }]}
        description="Pasangan jurnal dengan nama mirip. Kemiripan nama bukan bukti duplikasi: periksa ISSN dan situs resmi sebelum menggabungkan. Penggabungan memindahkan seluruh riwayat akreditasi, sumber dan kategori ke jurnal yang dipertahankan."
      />
      <form method="get" className="mb-5 flex items-end gap-2">
        <div>
          <label htmlFor="ambang" className="mb-1 block text-xs font-medium text-ink-muted">Ambang kemiripan nama</label>
          <select id="ambang" name="ambang" defaultValue={String(threshold)} className="h-10 rounded-md border border-line-strong bg-white px-3 text-sm">
            {[0.6, 0.7, 0.75, 0.8, 0.9].map((t) => (
              <option key={t} value={t}>{Math.round(t * 100)}%</option>
            ))}
          </select>
        </div>
        <button type="submit" className="h-10 rounded-md border border-line-strong bg-white px-4 text-sm font-medium transition-colors duration-150 hover:bg-navy-50">Terapkan</button>
      </form>
      {error ? <Alert tone="danger" title="Gagal memuat kandidat">{error.message}</Alert> : null}
      {pairs && pairs.length > 0 ? (
        <ul className="space-y-3">
          {pairs.map((p) => (
            <li key={`${p.journal_a}-${p.journal_b}`}>
              <MergePair
                a={{ id: p.journal_a, name: p.name_a, issn: p.issn_a }}
                b={{ id: p.journal_b, name: p.name_b, issn: p.issn_b }}
                similarity={p.similarity}
              />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Copy} title="Tidak ada kandidat duplikasi" description={`Tidak ada pasangan jurnal dengan kemiripan nama ≥ ${Math.round(threshold * 100)}%.`} />
      )}
    </div>
  );
}
