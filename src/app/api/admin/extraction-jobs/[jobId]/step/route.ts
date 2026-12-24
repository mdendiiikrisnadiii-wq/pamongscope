import { NextResponse } from "next/server";

import { AuthorizationError, assertAdmin } from "@/lib/auth/dal";
import { processNextChunk } from "@/lib/sk/pipeline";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

// One AI call per request; the browser calls this repeatedly until the job completes.
export const maxDuration = 300;

export async function POST(_request: Request, ctx: RouteContext<"/api/admin/extraction-jobs/[jobId]/step">) {
  const { jobId } = await ctx.params;
  if (!isUuid(jobId)) return NextResponse.json({ state: "error", message: "Job tidak valid." }, { status: 400 });
  try {
    const user = await assertAdmin();
    const supabase = await createClient();
    const result = await processNextChunk(supabase, user.id, jobId);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ state: "error", message: error.message, retryable: false, code: "forbidden" }, { status: 403 });
    }
    console.error("[extraction-step]", error);
    return NextResponse.json(
      { state: "error", message: "Kesalahan sistem saat memproses dokumen.", retryable: true, code: "server_error" },
      { status: 500 },
    );
  }
}
