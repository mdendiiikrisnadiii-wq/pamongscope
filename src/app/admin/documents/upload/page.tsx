import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Upload SK Akreditasi" };

export default async function UploadPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: docs }, { data: limits }] = await Promise.all([
    supabase
      .from("accreditation_documents")
      .select("id, internal_number, decree_number, title")
      .neq("status", "archived")
      .order("uploaded_at", { ascending: false })
      .limit(200),
    supabase.from("application_settings").select("value").eq("key", "upload_limits").maybeSingle(),
  ]);
  const maxMb = Number((limits?.value as { sk_max_mb?: number } | null)?.sk_max_mb ?? 50);

  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="SK Document Management"
        title="Unggah SK akreditasi"
        breadcrumbs={[{ href: "/admin/documents", label: "Dokumen SK" }]}
        description="Berkas disimpan di penyimpanan privat dan hanya dapat dibuka administrator sampai dokumen diterbitkan. Pemrosesan dijalankan setelah unggah, dan tidak ada data yang masuk ke database resmi sebelum Anda memeriksanya."
      />
      <UploadForm
        maxMb={maxMb}
        documents={(docs ?? []).map((d) => ({
          id: d.id,
          label: `${d.decree_number ?? d.internal_number} — ${d.title ?? "tanpa judul"}`,
        }))}
      />
    </div>
  );
}
