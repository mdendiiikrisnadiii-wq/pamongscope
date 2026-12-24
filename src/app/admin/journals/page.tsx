import type { Metadata } from "next";

import { JournalAdminList } from "@/components/admin/journal-admin-list";
import { requireAdmin } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Journal Database Management" };

export default async function JournalsAdminPage({ searchParams }: PageProps<"/admin/journals">) {
  await requireAdmin();
  return (
    <JournalAdminList
      basePath="/admin/journals"
      eyebrow="Journal Database Management"
      title="Database jurnal"
      description="Semua jurnal, termasuk yang nonaktif. Jurnal tidak pernah dihapus: nonaktifkan atau gabungkan agar riwayat akreditasinya tetap utuh."
      issueOptions={["no_scope", "metadata_unverified", "no_category", "no_accreditation", "conflict"]}
      searchParams={await searchParams}
    />
  );
}
