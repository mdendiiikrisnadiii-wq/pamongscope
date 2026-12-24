import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/dal";
import { SK_BUCKET } from "@/lib/sk/pipeline";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

/**
 * Short-lived signed URL for an SK PDF. Authorisation is enforced twice by
 * Postgres RLS: the document row is visible only to admins or (when published)
 * to active users, and the storage policy applies the same rule to the object.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/documents/[id]/file">) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ message: "Dokumen tidak valid." }, { status: 400 });

  const user = await getCurrentUser();
  if (!user || user.status !== "active") {
    return NextResponse.json({ message: "Silakan masuk untuk melihat dokumen." }, { status: 401 });
  }

  const supabase = await createClient();
  const { data: doc } = await supabase
    .from("accreditation_documents")
    .select("storage_path, file_name, status")
    .eq("id", id)
    .maybeSingle();
  if (!doc) return NextResponse.json({ message: "Dokumen tidak ditemukan atau Anda tidak memiliki akses." }, { status: 404 });

  const { data, error } = await supabase.storage.from(SK_BUCKET).createSignedUrl(doc.storage_path, 300);
  if (error || !data?.signedUrl) {
    return NextResponse.json({ message: "Tautan dokumen tidak dapat dibuat." }, { status: 404 });
  }

  const page = Number(new URL(request.url).searchParams.get("page"));
  const target = Number.isInteger(page) && page > 0 ? `${data.signedUrl}#page=${page}` : data.signedUrl;
  return NextResponse.redirect(target, { status: 303, headers: { "Cache-Control": "no-store" } });
}
