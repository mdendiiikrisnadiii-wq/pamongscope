import type { Metadata } from "next";
import Link from "next/link";
import { Bookmark } from "lucide-react";

import { JournalCard, type JournalSearchRow } from "@/components/journals/journal-card";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth/dal";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

import { SavedNote } from "./saved-note";

export const metadata: Metadata = { title: "My Saved Journals" };

export default async function SavedPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: saved }, { data: compare }] = await Promise.all([
    supabase.from("saved_journals").select("journal_id, note, created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("comparison_sessions").select("journal_ids").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle(),
  ]);
  const ids = (saved ?? []).map((s) => s.journal_id);
  const { data: rows } = ids.length
    ? await supabase.rpc("search_journals", { p_journal_ids: ids, p_limit: 100, p_sort: "name_asc" })
    : { data: [] };
  const byId = new Map((rows ?? []).map((r) => [r.id, r]));
  const compareIds = new Set(compare?.journal_ids ?? []);
  const unavailable = ids.filter((id) => !byId.has(id)).length;

  return (
    <div>
      <PageHeader
        eyebrow="My Saved Journals"
        title="Jurnal tersimpan"
        description="Daftar pribadi Anda. Tambahkan catatan, misalnya rencana artikel atau tenggat submission."
      />
      {unavailable ? (
        <p className="mb-4 text-sm text-ink-muted">{unavailable} jurnal tersimpan sedang tidak aktif di database dan tidak ditampilkan.</p>
      ) : null}
      {ids.length && rows?.length ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {(saved ?? []).map((s) => {
            const j = byId.get(s.journal_id);
            if (!j) return null;
            return (
              <li key={s.journal_id} className="flex flex-col gap-2">
                <JournalCard j={j as JournalSearchRow} saved inCompare={compareIds.has(j.id)} />
                <div className="rounded-md border border-line bg-white px-4 py-3">
                  <p className="mb-1 text-xs text-ink-muted">Disimpan {formatDate(s.created_at)}</p>
                  <SavedNote journalId={j.id} initial={s.note ?? ""} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={Bookmark}
          title="Belum ada jurnal tersimpan"
          description="Simpan jurnal dari Explorer, halaman detail, atau hasil AI Journal Matcher."
          action={<Button asChild><Link href="/app/journals">Jelajahi jurnal</Link></Button>}
        />
      )}
    </div>
  );
}
