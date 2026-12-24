import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileUp, History, ScanText } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/misc";
import { getAIStatus } from "@/lib/ai";
import { describeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { DOCUMENT_STATUS_LABEL, SINTA_RANKS } from "@/lib/constants";
import { formatDateTime, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin Dashboard" };

type AdminStats = {
  journals_total: number;
  journals_active: number;
  journals_inactive: number;
  documents_total: number;
  documents_published: number;
  documents_pending: number;
  accreditations_verified: number;
  records_pending_review: number;
  records_approved_unapplied: number;
  journals_period_ended: number;
  journals_conflict: number;
  accreditations_under_review: number;
  journals_without_scope: number;
  journals_unverified_metadata: number;
  by_rank: Record<string, number>;
  by_category: { name: string; count: number }[];
  users_total: number;
  users_pending: number;
  analyses_total: number;
  analyses_30d: number;
  ai_calls_24h: number;
  ai_errors_24h: number;
  recent_uploads: { id: string; internal_number: string; file_name: string; status: string; uploaded_at: string; decree_number: string | null }[];
  recent_activity: { id: number; action: string; table_name: string | null; record_id: string | null; created_at: string; actor_name: string | null }[];
};

const DOC_TONE: Record<string, "neutral" | "warning" | "success" | "danger" | "gold"> = {
  uploaded: "neutral",
  processing: "gold",
  extracted: "gold",
  in_review: "warning",
  published: "success",
  rejected: "danger",
  archived: "neutral",
};

export default async function AdminDashboard() {
  const user = await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_dashboard_stats");
  const s = (data ?? {}) as Partial<AdminStats>;
  const ai = getAIStatus();
  const isEmpty = (s.journals_total ?? 0) === 0 && (s.documents_total ?? 0) === 0;
  const maxRank = Math.max(1, ...SINTA_RANKS.map((r) => s.by_rank?.[String(r)] ?? 0));
  const maxCategory = Math.max(1, ...(s.by_category ?? []).map((c) => c.count));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="PAMONGSCOPE Admin Control Center"
        title="Ringkasan operasional"
        description={`Masuk sebagai ${user.fullName}. Semua angka di halaman ini dihitung langsung dari database.`}
        actions={
          <Button asChild variant="gold">
            <Link href="/admin/documents/upload"><FileUp aria-hidden="true" /> Unggah SK akreditasi</Link>
          </Button>
        }
      />

      {error ? <Alert tone="danger" title="Statistik tidak dapat dimuat">{error.message}</Alert> : null}
      {!ai.configured ? (
        <Alert tone="warning" title="Integrasi AI belum siap">
          {ai.message} <Link href="/admin/ai">Buka Konfigurasi AI</Link>.
        </Alert>
      ) : ai.isDemo ? (
        <Alert tone="warning" title="Mode DEMO aktif">{ai.message}</Alert>
      ) : null}

      {isEmpty ? (
        <section aria-labelledby="mulai" className="grid gap-6 rounded-lg border border-line bg-white p-6 shadow-card lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">Database masih kosong</p>
            <h2 id="mulai" className="text-2xl font-semibold">Mulai dari dokumen resmi</h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              Seluruh data akreditasi PAMONGSCOPE berasal dari SK yang Anda unggah dan verifikasi. Belum ada angka yang ditampilkan karena belum ada data.
            </p>
          </div>
          <ol className="space-y-3 text-sm">
            {[
              ["Unggah PDF SK akreditasi jurnal", "Berkas disimpan privat; hanya administrator yang dapat membukanya sebelum diterbitkan."],
              ["Jalankan pemrosesan", "Tabel lampiran berformat standar dibaca langsung dari teks PDF; halaman lain dan hasil pindai dibaca Claude API."],
              ["Periksa tabel hasil ekstraksi", "Bandingkan dengan pratinjau PDF, perbaiki baris bertanda, lalu setujui."],
              ["Terapkan ke database", "Jurnal dan riwayat akreditasi diperbarui dalam satu transaksi dan tercatat di audit log."],
            ].map(([title, body], i) => (
              <li key={title} className="flex gap-3">
                <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-md bg-navy-900 text-xs font-semibold text-white">{i + 1}</span>
                <span>
                  <span className="block font-medium text-navy-900">{title}</span>
                  <span className="text-ink-muted">{body}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section aria-labelledby="angka" className="space-y-3">
        <h2 id="angka" className="sr-only">Angka utama</h2>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-4">
          {[
            { label: "Jurnal terdaftar", value: s.journals_total, href: "/admin/journals", note: `${formatNumber(s.journals_inactive)} nonaktif` },
            { label: "Dokumen SK", value: s.documents_total, href: "/admin/documents", note: `${formatNumber(s.documents_published)} diterbitkan` },
            { label: "Akreditasi terverifikasi", value: s.accreditations_verified, href: "/admin/accreditations", note: "dari SK terbit" },
            { label: "SK menunggu verifikasi", value: s.documents_pending, href: "/admin/review", note: `${formatNumber(s.records_pending_review)} baris belum diperiksa` },
          ].map((item) => (
            <Link key={item.label} href={item.href} className="group bg-white p-5 transition-colors duration-150 hover:bg-navy-50">
              <p className="text-xs text-ink-muted">{item.label}</p>
              <p className="tabular mt-1 font-display text-3xl font-semibold text-navy-900">{formatNumber(item.value)}</p>
              <p className="mt-1 text-xs text-ink-muted">{item.note}</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Perlu tindakan</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-line text-sm">
              {[
                { label: "Baris ekstraksi disetujui, belum diterapkan", value: s.records_approved_unapplied, href: "/admin/review" },
                { label: "Jurnal dengan masa akreditasi berakhir", value: s.journals_period_ended, href: "/admin/verification?filter=period_ended" },
                { label: "Jurnal dengan data akreditasi bertentangan", value: s.journals_conflict, href: "/admin/verification?filter=conflict" },
                { label: "Akreditasi dalam pemeriksaan", value: s.accreditations_under_review, href: "/admin/accreditations?status=under_review" },
                { label: "Jurnal aktif tanpa Focus & Scope", value: s.journals_without_scope, href: "/admin/metadata?filter=no_scope" },
                { label: "Metadata jurnal belum diverifikasi", value: s.journals_unverified_metadata, href: "/admin/metadata?filter=unverified" },
                { label: "Akun menunggu persetujuan", value: s.users_pending, href: "/admin/users?status=pending" },
              ].map((row) => (
                <li key={row.label}>
                  <Link href={row.href} className="flex items-center justify-between gap-4 py-3 transition-colors duration-150 hover:text-navy-700">
                    <span>{row.label}</span>
                    <span className="flex items-center gap-2">
                      <span className={`tabular font-semibold ${(row.value ?? 0) > 0 ? "text-warning-700" : "text-ink-muted"}`}>{formatNumber(row.value)}</span>
                      <ArrowRight className="size-3.5 text-ink-muted" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Jurnal terakreditasi per peringkat</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <caption className="sr-only">Jumlah jurnal aktif dengan akreditasi terverifikasi yang berlaku, per peringkat SINTA</caption>
              <tbody>
                {SINTA_RANKS.map((rank) => {
                  const n = s.by_rank?.[String(rank)] ?? 0;
                  return (
                    <tr key={rank}>
                      <th scope="row" className="w-20 py-1.5 text-left font-medium text-navy-900">SINTA {rank}</th>
                      <td className="py-1.5">
                        <div className="h-2 rounded-sm bg-navy-50">
                          <div className="h-2 rounded-sm bg-navy-800" style={{ width: `${(n / maxRank) * 100}%` }} />
                        </div>
                      </td>
                      <td className="tabular w-14 py-1.5 text-right">{formatNumber(n)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-ink-muted">Hanya akreditasi terverifikasi dari SK terbit yang masa berlakunya mencakup hari ini.</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Jurnal per bidang ilmu</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {(s.by_category ?? []).map((c) => (
                <li key={c.name} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                  <span>{c.name}</span>
                  <span className="tabular text-right text-ink-muted">{formatNumber(c.count)}</span>
                  <span className="col-span-2 h-1.5 rounded-sm bg-navy-50">
                    <span className="block h-1.5 rounded-sm bg-gold-500" style={{ width: `${(c.count / maxCategory) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Unggahan terakhir</CardTitle>
            <Link href="/admin/documents" className="text-sm text-navy-800 hover:underline">Semua</Link>
          </CardHeader>
          <CardContent>
            {s.recent_uploads?.length ? (
              <ul className="divide-y divide-line text-sm">
                {s.recent_uploads.map((d) => (
                  <li key={d.id} className="py-2.5">
                    <Link href={`/admin/documents/${d.id}`} className="font-medium text-navy-900 wrap-anywhere hover:underline">{d.decree_number ?? d.internal_number}</Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <Badge tone={DOC_TONE[d.status] ?? "neutral"}>{DOCUMENT_STATUS_LABEL[d.status] ?? d.status}</Badge>
                      {formatDateTime(d.uploaded_at)}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={ScanText} title="Belum ada dokumen" description="Dokumen SK yang diunggah akan tampil di sini." className="py-6" />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Aktivitas administrator</CardTitle>
            <Link href="/admin/audit" className="text-sm text-navy-800 hover:underline">Audit log</Link>
          </CardHeader>
          <CardContent>
            {s.recent_activity?.length ? (
              <ul className="space-y-2.5 text-sm">
                {s.recent_activity.map((a) => (
                  <li key={a.id}>
                    <p className="text-navy-900">{describeAudit(a.action, a.table_name)}</p>
                    <p className="text-xs text-ink-muted">{a.actor_name ?? "Sistem"} · {formatDateTime(a.created_at)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={History} title="Belum ada aktivitas" description="Setiap perubahan data tercatat otomatis di audit log." className="py-6" />
            )}
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="pemakaian" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-4">
        <h2 id="pemakaian" className="sr-only">Pemakaian</h2>
        {[
          ["Pengguna terdaftar", s.users_total],
          ["Analisis artikel (30 hari)", s.analyses_30d],
          ["Panggilan AI (24 jam)", s.ai_calls_24h],
          ["Panggilan AI gagal (24 jam)", s.ai_errors_24h],
        ].map(([label, value]) => (
          <div key={label as string} className="bg-white p-4">
            <p className="text-xs text-ink-muted">{label}</p>
            <p className="tabular mt-1 text-xl font-semibold text-navy-900">{formatNumber(value as number)}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
