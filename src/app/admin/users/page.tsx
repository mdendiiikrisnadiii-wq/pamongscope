import type { Metadata } from "next";
import Link from "next/link";
import { Search, Users } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Pagination, buildHref } from "@/components/layout/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { ACCOUNT_STATUS_LABEL, USER_TYPE_LABEL } from "@/lib/constants";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/utils";

import { UserActions } from "./user-actions";

export const metadata: Metadata = { title: "User Management" };

const PAGE_SIZE = 25;
const STATUS_TONE = { pending: "warning", active: "success", suspended: "danger" } as const;

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = firstParam(sp.q)?.trim().slice(0, 100) ?? "";
  const status = firstParam(sp.status) ?? "";
  const role = firstParam(sp.peran) ?? "";
  const type = firstParam(sp.jenis) ?? "";
  const page = Math.max(1, Number(firstParam(sp.page)) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("profiles")
    .select("id, full_name, email, role, user_type, institution, unit, status, status_reason, last_seen_at, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status in ACCOUNT_STATUS_LABEL) query = query.eq("status", status as "active");
  if (role === "admin" || role === "user") query = query.eq("role", role);
  if (type in USER_TYPE_LABEL) query = query.eq("user_type", type as "dosen");
  if (q) {
    const safe = q.replace(/[%,()]/g, " ");
    query = query.or(`full_name.ilike.%${safe}%,email.ilike.%${safe}%,institution.ilike.%${safe}%`);
  }
  const [{ data: users, count, error }, { data: settings }, ...statusCounts] = await Promise.all([
    query,
    supabase.from("application_settings").select("value").eq("key", "registration_mode").maybeSingle(),
    ...(["pending", "active", "suspended"] as const).map((s) =>
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", s),
    ),
  ]);
  const counts = { pending: statusCounts[0]?.count ?? 0, active: statusCounts[1]?.count ?? 0, suspended: statusCounts[2]?.count ?? 0 };
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const params = { q, status, peran: role, jenis: type };
  const filtered = Boolean(q || status || role || type);
  const mode = settings?.value === "approval" ? "approval" : "open";

  return (
    <div>
      <PageHeader
        eyebrow="User Management"
        title="Pengguna"
        description="Kelola persetujuan, penangguhan dan peran akun. Kata sandi tidak tersimpan dalam bentuk yang dapat dibaca; administrator hanya dapat mengirim tautan atur ulang."
      />
      <p className="mb-4 text-sm text-ink-muted">
        Mode registrasi saat ini: <span className="font-medium text-navy-900">{mode === "approval" ? "perlu persetujuan administrator" : "terbuka (langsung aktif)"}</span> ·{" "}
        <Link href="/admin/settings" className="underline">ubah</Link>
      </p>
      <nav aria-label="Status akun" className="mb-5 flex flex-wrap gap-2">
        {(["pending", "active", "suspended"] as const).map((s) => (
          <Link
            key={s}
            href={buildHref("/admin/users", { ...params, status: status === s ? "" : s })}
            aria-current={status === s ? "true" : undefined}
            className={
              status === s
                ? "rounded-md border border-navy-900 bg-navy-900 px-3 py-1.5 text-xs font-medium text-white"
                : "rounded-md border border-line-strong bg-white px-3 py-1.5 text-xs font-medium text-navy-900 transition-colors duration-150 hover:border-navy-700"
            }
          >
            {ACCOUNT_STATUS_LABEL[s]} <span className="tabular opacity-80">{formatNumber(counts[s])}</span>
          </Link>
        ))}
      </nav>
      <form method="get" role="search" className="mb-5 grid gap-2 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end">
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <div>
          <label htmlFor="uq" className="mb-1 block text-xs font-medium text-ink-muted">Cari</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <input id="uq" name="q" type="search" defaultValue={q} placeholder="Nama, email, institusi" className="h-10 w-full rounded-md border border-line-strong bg-white pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-navy-700" />
          </div>
        </div>
        <div>
          <label htmlFor="urole" className="mb-1 block text-xs font-medium text-ink-muted">Peran</label>
          <NativeSelect id="urole" name="peran" defaultValue={role}>
            <option value="">Semua</option>
            <option value="user">Pengguna</option>
            <option value="admin">Administrator</option>
          </NativeSelect>
        </div>
        <div>
          <label htmlFor="utype" className="mb-1 block text-xs font-medium text-ink-muted">Jenis</label>
          <NativeSelect id="utype" name="jenis" defaultValue={type}>
            <option value="">Semua</option>
            {Object.entries(USER_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">Terapkan</Button>
          {filtered ? <Button asChild variant="ghost"><Link href="/admin/users">Reset</Link></Button> : null}
        </div>
      </form>
      {error ? <Alert tone="danger" title="Gagal memuat pengguna">{error.message}</Alert> : null}
      {users && users.length ? (
        <>
          <Table caption="Daftar pengguna">
            <THead>
              <TR>
                <TH>Pengguna</TH>
                <TH>Jenis & institusi</TH>
                <TH>Peran</TH>
                <TH>Status</TH>
                <TH>Aktivitas</TH>
                <TH><span className="sr-only">Tindakan</span></TH>
              </TR>
            </THead>
            <TBody>
              {users.map((u) => (
                <TR key={u.id}>
                  <TD className="min-w-56">
                    <p className="font-medium">{u.full_name || "—"}{u.id === me.id ? <span className="ml-1 text-xs text-ink-muted">(Anda)</span> : null}</p>
                    <p className="text-xs text-ink-muted">{u.email}</p>
                  </TD>
                  <TD className="min-w-44 text-xs">
                    <p>{USER_TYPE_LABEL[u.user_type] ?? u.user_type}</p>
                    <p className="text-ink-muted">{[u.institution, u.unit].filter(Boolean).join(" · ") || "—"}</p>
                  </TD>
                  <TD><Badge tone={u.role === "admin" ? "gold" : "neutral"}>{u.role === "admin" ? "Administrator" : "Pengguna"}</Badge></TD>
                  <TD className="min-w-32">
                    <Badge tone={STATUS_TONE[u.status]}>{ACCOUNT_STATUS_LABEL[u.status]}</Badge>
                    {u.status === "suspended" && u.status_reason ? <p className="mt-1 max-w-48 text-xs text-ink-muted">{u.status_reason}</p> : null}
                  </TD>
                  <TD className="whitespace-nowrap text-xs text-ink-muted">
                    <p>Daftar {formatDate(u.created_at)}</p>
                    <p>Terakhir {u.last_seen_at ? formatDateTime(u.last_seen_at) : "—"}</p>
                  </TD>
                  <TD className="text-right">
                    {u.id !== me.id ? <UserActions user={{ id: u.id, name: u.full_name || u.email, status: u.status, role: u.role }} /> : null}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <Pagination page={page} totalPages={totalPages} hrefFor={(p) => buildHref("/admin/users", { ...params, page: p })} />
        </>
      ) : (
        <EmptyState icon={Users} title={filtered ? "Tidak ada pengguna yang cocok" : "Belum ada pengguna"} description={filtered ? "Ubah filter pencarian." : "Pengguna muncul setelah mendaftar melalui halaman registrasi."} />
      )}
    </div>
  );
}
