import { NextResponse } from "next/server";

import { AuthorizationError, assertUser } from "@/lib/auth/dal";
import { advanceAnalysis } from "@/lib/matcher/pipeline";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

export const maxDuration = 300;

/** Advance one stage (analysis or matching) of the caller's own article analysis. */
export async function POST(_req: Request, ctx: RouteContext<"/api/matcher/[id]/step">) {
  try {
    const user = await assertUser();
    const { id } = await ctx.params;
    if (!isUuid(id)) return NextResponse.json({ state: "failed", message: "Analisis tidak valid.", retryable: false }, { status: 400 });
    const supabase = await createClient();
    const result = await advanceAnalysis(supabase, user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ state: "failed", message: error.message, retryable: false }, { status: 403 });
    }
    console.error("[matcher-step]", error);
    return NextResponse.json({ state: "failed", message: "Terjadi kesalahan server.", retryable: true }, { status: 500 });
  }
}
