import type { Metadata } from "next";

import { EMPTY_JOURNAL, JournalForm } from "@/components/admin/journal-form";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tambah jurnal" };

export default async function NewJournalPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data: categories } = await supabase.from("journal_categories").select("id, name").order("sort_order");
  return (
    <div className="max-w-4xl">
      <PageHeader
        eyebrow="Journal Database Management"
        title="Tambah jurnal secara manual"
        breadcrumbs={[{ label: "Database jurnal", href: "/admin/journals" }]}
        description="Status akreditasi tidak dapat diisi di sini. Peringkat SINTA hanya berasal dari SK resmi yang diunggah dan diverifikasi."
      />
      <Alert tone="info" title="Isi dari sumber resmi" className="mb-6">
        Salin data dari situs resmi jurnal atau portal ISSN. Jangan mengisi perkiraan: kolom yang tidak diketahui biarkan kosong.
      </Alert>
      <JournalForm initial={EMPTY_JOURNAL} categories={categories ?? []} />
    </div>
  );
}
