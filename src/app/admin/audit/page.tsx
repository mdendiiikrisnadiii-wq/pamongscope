import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Pagination, buildHref } from "@/components/layout/pagination";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/misc";
import { AUDIT_ACTION_LABEL, AUDIT_TABLE_LABEL, describeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { formatDateTime } from "@/lib/format";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { firstParam, isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit Logs" };

const PAGE_SIZE = 30;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function show(v: Json | undefined): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return v.length > 160 ? `${v.slice(0, 160)}…` : v;
  const s = JSON.stringify(v);
  return s.length > 160 ? `${s.slice(0, 160)}…` : s;
}

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireAdmin();
  const sp = await searchParams;
  const table = firstParam(sp.tabel) ?? "";
  const record = firstParam(sp.id)?.trim().slice(0, 100) ?? "";
  const action = firstParam(sp.aksi) ?? "";
  const actor = firstParam(sp.oleh) ?? "";
  const from = firstParam(sp.dari) ?? "";
  const to = firstParam(sp.sampai) ?? "";
  const page = Math.max(1, Number(firstParam(sp.page)) || 1);

  const supabase = await createClient();
  let q = supabase
    .from("audit_logs")
    .select("id, actor_id, action, table_name, record_id, old_data, new_data, changed_fields, context, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (table in AUDIT_TABLE_LABEL) q = q.eq("table_name", table);
  if (record) q = q.eq("record_id", record);
  if (action in AUDIT_ACTION_LABEL) q = q.eq("action", action);
  if (isUuid(actor)) q = q.eq("actor_id", actor);
  if (DATE_RE.test(from)) q = q.gte("created_at", `${from}T00:00:00+07:00`);
  if (DATE_RE.test(to)) q = q.lte("created_at", `${to}T23:59:59.999+07:00`);
  const { data: rows, count, error } = await q;

  const actorIds = [...new Set((rows ?? []).map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", actorIds)
    : { data: [] };
  const actorName = new Map((actors ?? []).map((a) => [a.id, a.full_name || a.email]));
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const params = { tabel: table, id: record, aksi: action, oleh: actor, dari: from, sampai: to };
  const filtered = Object.values(params).some(Boolean);

  return (
    <div>
      <PageHeader
        eyebrow="Audit Logs"
        title="Jejak audit"
        description="Catatan permanen setiap perubahan data resmi, pengguna dan pengaturan. Log tidak dapat diubah atau dihapus dari aplikasi."
      />
      <form method="get" className="mb-5 grid gap-3 rounded-lg border border-line bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_9rem_9rem_auto] lg:items-end">
        <div>
          <label htmlFor="a-table" className="mb-1 block text-xs font-medium text-ink-muted">Data</label>
          <NativeSelect id="a-table" name="tabel" defaultValue={table}>
            <option value="">Semua</option>
            {Object.entries(AUDIT_TABLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </div>
        <div>
          <label htmlFor="a-action" className="mb-1 block text-xs font-medium text-ink-muted">Tindakan</label>
          <NativeSelect id="a-action" name="aksi" defaultValue={action}>
            <option value="">Semua</option>
            {Object.entries(AUDIT_ACTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </div>
        <div>
          <label htmlFor="a-id" className="mb-1 block text-xs font-medium text-ink-muted">ID rekaman</label>
          <input id="a-id" name="id" defaultValue={record} className="h-10 w-full rounded-md border border-line-strong bg-white px-3 font-mono text-xs focus-visible:outline-2 focus-visible:outline-navy-700" />
        </div>
        <div>
          <label htmlFor="a-from" className="mb-1 block text-xs font-medium text-ink-muted">Dari</label>
          <input id="a-from" name="dari" type="date" defaultValue={from} className="h-10 w-full rounded-md border border-line-strong bg-white px-2 text-sm focus-visible:outline-2 focus-visible:outline-navy-700" />
        </div>
        <div>
          <label htmlFor="a-to" className="mb-1 block text-xs font-medium text-ink-muted">Sampai</label>
          <input id="a-to" name="sampai" type="date" defaultValue={to} className="h-10 w-full rounded-md border border-line-strong bg-white px-2 text-sm focus-visible:outline-2 focus-visible:outline-navy-700" />
        </div>
        <div className="flex gap-2">
          {actor ? <input type="hidden" name="oleh" value={actor} /> : null}
          <Button type="submit" variant="secondary">Saring</Button>
          {filtered ? <Button asChild variant="ghost"><Link href="/admin/audit">Reset</Link></Button> : null}
        </div>
      </form>
      {error ? <Alert tone="danger" title="Gagal memuat log">{error.message}</Alert> : null}
      {rows && rows.length ? (
        <>
          <p className="mb-2 text-xs text-ink-muted">{count} entri</p>
          <ol className="divide-y divide-line rounded-lg border border-line bg-white shadow-card">
            {rows.map((r) => {
              const oldD = (r.old_data ?? {}) as Record<string, Json>;
              const newD = (r.new_data ?? {}) as Record<string, Json>;
              const fields = r.changed_fields ?? [];
              const label = (newD.name ?? oldD.name ?? newD.full_name ?? oldD.full_name ?? newD.decree_number ?? newD.key ?? null) as string | null;
              return (
                <li key={r.id} className="px-4 py-3">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-4">
                    <time dateTime={r.created_at} className="w-40 shrink-0 text-xs text-ink-muted tabular">{formatDateTime(r.created_at)}</time>
                    <div className="min-w-0 flex-1 text-sm">
                      <span className="font-medium">{describeAudit(r.action, r.table_name)}</span>
                      {label ? <span className="text-ink-muted"> — {String(label)}</span> : null}
                      <span className="block text-xs text-ink-muted">
                        oleh{" "}
                        {r.actor_id ? (
                          <Link href={buildHref("/admin/audit", { ...params, oleh: r.actor_id, page: undefined })} className="underline">
                            {actorName.get(r.actor_id) ?? "akun terhapus"}
                          </Link>
                        ) : (
                          "sistem"
                        )}
                        {r.record_id && r.table_name ? (
                          <>
                            {" · "}
                            <Link href={buildHref("/admin/audit", { tabel: r.table_name, id: r.record_id })} className="font-mono underline">{r.record_id.slice(0, 8)}</Link>
                          </>
                        ) : null}
                      </span>
                    </div>
                  </div>
                  {fields.length || r.context ? (
                    <details className="mt-2 sm:ml-44">
                      <summary className="cursor-pointer text-xs font-medium text-navy-700">
                        {fields.length ? `${fields.length} kolom berubah: ${fields.slice(0, 4).join(", ")}${fields.length > 4 ? "…" : ""}` : "Detail"}
                      </summary>
                      <div className="relative mt-2 overflow-x-auto">
                        {fields.length ? (
                          <table className="w-full min-w-[32rem] text-xs">
                            <caption className="sr-only">Perubahan kolom</caption>
                            <thead><tr className="text-left text-ink-muted"><th className="py-1 pr-3 font-medium">Kolom</th><th className="py-1 pr-3 font-medium">Sebelum</th><th className="py-1 font-medium">Sesudah</th></tr></thead>
                            <tbody>
                              {fields.map((f) => (
                                <tr key={f} className="border-t border-line align-top">
                                  <td className="py-1 pr-3 font-mono">{f}</td>
                                  <td className="py-1 pr-3 break-all text-danger-700">{show(oldD[f])}</td>
                                  <td className="py-1 break-all text-success-700">{show(newD[f])}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : null}
                        {r.context ? <pre className="mt-2 whitespace-pre-wrap break-all rounded-md bg-paper p-2 text-xs">{JSON.stringify(r.context, null, 2).slice(0, 2000)}</pre> : null}
                      </div>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ol>
          <Pagination page={page} totalPages={totalPages} hrefFor={(p) => buildHref("/admin/audit", { ...params, page: p })} />
        </>
      ) : (
        <EmptyState icon={ScrollText} title={filtered ? "Tidak ada entri yang cocok" : "Belum ada aktivitas tercatat"} description={filtered ? "Ubah filter." : "Entri muncul saat administrator mengubah data."} />
      )}
    </div>
  );
}
