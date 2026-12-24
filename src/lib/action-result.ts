import { AuthorizationError } from "@/lib/auth/dal";

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok<T>(data?: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

/** Map zod issues to a { field: message } record for forms. */
export function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

/** Turn unknown errors into a user-safe message without leaking internals. */
export function toActionError(error: unknown, fallback = "Terjadi kesalahan. Silakan coba lagi."): ActionResult<never> {
  if (error instanceof AuthorizationError) return fail(error.message);
  if (error && typeof error === "object" && "message" in error && typeof (error as { message: unknown }).message === "string") {
    const msg = (error as { message: string }).message;
    // Postgres/RLS messages written in Indonesian by our own functions are safe to surface.
    if (/^(Tidak|Hanya|Minimal|Riwayat|ISSN|Dokumen|Jurnal|Administrator|Sesi|Akun|Alasan|Status|Catatan|Data|Kategori|Bobot|Pengaturan|Pengguna)/.test(msg)) return fail(msg);
    if (/row-level security/i.test(msg)) return fail("Akses ditolak oleh kebijakan keamanan data.");
    if (/duplicate key|23505/i.test(msg)) return fail("Data yang sama sudah terdaftar (duplikat).");
  }
  console.error("[action-error]", error);
  return fail(fallback);
}
