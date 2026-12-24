import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: ProfileRow["role"];
  userType: ProfileRow["user_type"];
  institution: string | null;
  unit: string | null;
  identityNumber: string | null;
  status: ProfileRow["status"];
  createdAt: string;
};

export class AuthorizationError extends Error {
  constructor(message = "Anda tidak memiliki akses untuk tindakan ini.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/**
 * Data Access Layer: the single place that turns the request's session into a
 * verified user + profile. Memoised per request with React cache().
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!profile) return null;

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role,
    userType: profile.user_type,
    institution: profile.institution,
    unit: profile.unit,
    identityNumber: profile.identity_number,
    status: profile.status,
    createdAt: profile.created_at,
  };
});

/** For pages: redirect anonymous/inactive visitors. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.status !== "active") redirect("/account-status");
  return user;
}

/** For admin pages: non-admins are sent back to their own dashboard. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/app?akses=ditolak");
  return user;
}

/** For Server Actions / Route Handlers: throw instead of redirecting. */
export async function assertUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthorizationError("Sesi berakhir. Silakan masuk kembali.");
  if (user.status !== "active") throw new AuthorizationError("Akun Anda belum aktif.");
  return user;
}

export async function assertAdmin(): Promise<CurrentUser> {
  const user = await assertUser();
  if (user.role !== "admin") throw new AuthorizationError("Hanya administrator yang dapat melakukan tindakan ini.");
  return user;
}
