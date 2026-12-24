import type { Metadata } from "next";

import { JournalAdminList } from "@/components/admin/journal-admin-list";
import { requireAdmin } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Verification Center" };

export default async function VerificationPage({ searchParams }: PageProps<"/admin/verification">) {
  await requireAdmin();
  return (
    <JournalAdminList
      basePath="/admin/verification"
      eyebrow="Verification Center"
      title="Pusat verifikasi"
      description="Jurnal yang status akreditasinya perlu keputusan operator: konflik antar-SK, masa berlaku yang sudah berakhir, atau riwayat yang belum terverifikasi. Keputusan diambil berdasarkan dokumen SK, bukan tebakan."
      defaultIssue="conflict"
      issueOptions={["conflict", "pending", "period_ended", "no_accreditation", "scope_unverified", "metadata_unverified"]}
      searchParams={await searchParams}
    />
  );
}
