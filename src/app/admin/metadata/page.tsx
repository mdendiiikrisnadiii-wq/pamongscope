import type { Metadata } from "next";

import { JournalAdminList } from "@/components/admin/journal-admin-list";
import { requireAdmin } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Journal Metadata Management" };

export default async function MetadataPage({ searchParams }: PageProps<"/admin/metadata">) {
  await requireAdmin();
  return (
    <JournalAdminList
      basePath="/admin/metadata"
      eyebrow="Journal Metadata Management"
      title="Kelengkapan metadata jurnal"
      description="Focus & Scope, tautan, APC, bahasa dan indeksasi menentukan kualitas rekomendasi. Lengkapi dari situs resmi jurnal, lalu tandai terverifikasi."
      defaultIssue="no_scope"
      issueOptions={["no_scope", "scope_unverified", "metadata_unverified", "no_website", "apc_unknown", "no_category"]}
      searchParams={await searchParams}
    />
  );
}
