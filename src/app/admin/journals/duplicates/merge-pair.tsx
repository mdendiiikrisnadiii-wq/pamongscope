"use client";

import * as React from "react";
import Link from "next/link";
import { GitMerge } from "lucide-react";

import { ReasonDialog } from "@/components/admin/reason-dialog";
import { Button } from "@/components/ui/button";

import { mergeJournals } from "../actions";

type J = { id: string; name: string; issn: string | null };

export function MergePair({ a, b, similarity }: { a: J; b: J; similarity: number }) {
  const [keep, setKeep] = React.useState<string>(a.id);
  const remove = keep === a.id ? b : a;
  const kept = keep === a.id ? a : b;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4 shadow-card sm:flex-row sm:items-center">
      <div className="grid flex-1 gap-2 sm:grid-cols-2">
        {[a, b].map((j) => (
          <div key={j.id} className="min-w-0">
            <Link href={`/admin/journals/${j.id}`} className="font-medium text-navy-900 hover:underline">{j.name}</Link>
            <p className="text-xs text-ink-muted tabular">{j.issn ?? "Tanpa ISSN"}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink-muted sm:w-28 sm:text-right">Kemiripan nama <span className="tabular font-semibold text-navy-900">{Math.round(similarity * 100)}%</span></p>
      <ReasonDialog
        trigger={<Button variant="secondary" size="sm"><GitMerge aria-hidden="true" /> Gabungkan</Button>}
        title="Gabungkan dua jurnal"
        description="Tindakan ini tidak dapat dibatalkan dari aplikasi. Jurnal yang dilebur berstatus 'Digabung' dan tetap tersimpan untuk jejak audit."
        label="Bukti / alasan (mis. ISSN sama di portal ISSN)"
        confirmLabel={`Pertahankan "${kept.name.slice(0, 30)}"`}
        tone="danger"
        onSubmit={(reason) => mergeJournals(kept.id, remove.id, reason)}
      >
        <fieldset>
          <legend className="text-sm font-medium text-navy-900">Jurnal yang dipertahankan</legend>
          <div className="mt-2 space-y-2">
            {[a, b].map((j) => (
              <label key={j.id} className="flex cursor-pointer items-start gap-2 rounded-md border border-line p-3 text-sm has-[:checked]:border-navy-900">
                <input type="radio" name="keep" value={j.id} checked={keep === j.id} onChange={() => setKeep(j.id)} className="mt-1 accent-navy-900" />
                <span>
                  <span className="block font-medium">{j.name}</span>
                  <span className="text-xs text-ink-muted tabular">{j.issn ?? "Tanpa ISSN"}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </ReasonDialog>
    </div>
  );
}
