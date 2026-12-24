import type { Metadata } from "next";

import { DemoBadge } from "@/components/admin/status-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/misc";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getAIStatus } from "@/lib/ai";
import { FEATURE_EFFORT } from "@/lib/ai/anthropic";
import { requireAdmin } from "@/lib/auth/dal";
import { formatDateTime, formatNumber, isoDaysAgo } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

import { AIConfigForm, TestConnectionButton } from "./ai-config-form";

export const metadata: Metadata = { title: "AI Configuration" };

const FEATURE_LABEL: Record<string, string> = {
  sk_extraction: "Ekstraksi SK",
  article_analysis: "Analisis artikel",
  journal_matching: "Penilaian jurnal",
  connection_test: "Uji koneksi",
};

export default async function AIConfigPage() {
  await requireAdmin();
  const status = getAIStatus();
  const supabase = await createClient();
  const since = isoDaysAgo(30);
  const [{ data: settings }, { data: logs }, { data: recentErrors }] = await Promise.all([
    supabase.from("application_settings").select("key, value").in("key", ["matching_weights", "ai_rate_limit"]),
    supabase.rpc("ai_usage_summary", { p_since: since }),
    supabase.from("ai_processing_logs").select("id, feature, status, model, error_message, created_at").neq("status", "success").order("created_at", { ascending: false }).limit(8),
  ]);
  const weights = (settings?.find((s) => s.key === "matching_weights")?.value ?? {}) as Record<string, number>;
  const rl = (settings?.find((s) => s.key === "ai_rate_limit")?.value ?? {}) as Record<string, number>;
  // Aggregated in the database: a per-row fetch would stop at the API's row limit.
  const usage = Object.keys(FEATURE_LABEL).map((f) => {
    const row = (logs ?? []).find((l) => l.feature === f);
    return {
      feature: f,
      calls: Number(row?.calls ?? 0),
      failed: Number(row?.failures ?? 0),
      input: Number(row?.input_tokens ?? 0),
      output: Number(row?.output_tokens ?? 0),
      avgSec: row?.avg_duration_ms != null ? Number(row.avg_duration_ms) / 1000 : null,
    };
  });

  return (
    <div className="max-w-5xl">
      <PageHeader
        eyebrow="AI Configuration"
        title="Konfigurasi AI"
        description="Claude API dipakai di server untuk membaca SK dan menganalisis artikel. Hasil AI selalu berupa saran: data resmi hanya berubah setelah disetujui administrator."
      />

      <section aria-labelledby="st-h" className="mb-6 rounded-lg border border-line bg-white p-6 shadow-card">
        <div className="flex flex-wrap items-start gap-4">
          <div className="mr-auto">
            <h2 id="st-h" className="text-lg font-semibold">Status penyedia AI</h2>
            <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
              <dt className="text-ink-muted">Penyedia</dt>
              <dd className="flex items-center gap-2 font-medium">{status.provider === "mock" ? "Mock (demonstrasi)" : "Anthropic Claude API"} {status.isDemo ? <DemoBadge /> : null}</dd>
              <dt className="text-ink-muted">Status</dt>
              <dd>{status.configured ? <Badge tone="success">Terkonfigurasi</Badge> : <Badge tone="danger">Perlu konfigurasi</Badge>}</dd>
              <dt className="text-ink-muted">Model</dt>
              <dd className="font-medium">{status.model ?? "—"}</dd>
              {status.provider === "anthropic" ? (
                <>
                  <dt className="text-ink-muted">Effort</dt>
                  <dd className="text-xs">
                    {process.env.ANTHROPIC_EFFORT
                      ? `${process.env.ANTHROPIC_EFFORT} (ANTHROPIC_EFFORT, semua fitur)`
                      : `SK ${FEATURE_EFFORT.sk} · analisis ${FEATURE_EFFORT.analysis} · penilaian ${FEATURE_EFFORT.scoring}`}
                  </dd>
                  <dt className="text-ink-muted">Fallback</dt>
                  <dd className="text-xs">Fallback sisi server aktif: bila model menolak permintaan, API mencoba model cadangan secara otomatis.</dd>
                </>
              ) : null}
            </dl>
          </div>
          <TestConnectionButton disabled={!status.configured} />
        </div>
        {status.message ? <Alert tone={status.configured ? "warning" : "danger"} title={status.configured ? "Mode demonstrasi" : "Konfigurasi diperlukan"} className="mt-4">{status.message}</Alert> : null}
        <div className="mt-4 rounded-md bg-paper p-4 text-xs text-ink-muted">
          <p className="font-semibold text-navy-900">Variabel lingkungan (diatur di server/Vercel, tidak pernah dari halaman ini)</p>
          <ul className="mt-1 space-y-0.5 font-mono">
            <li>ANTHROPIC_API_KEY — wajib di production; tidak pernah dikirim ke browser</li>
            <li>ANTHROPIC_MODEL — opsional, bawaan claude-opus-5-6</li>
            <li>ANTHROPIC_EFFORT — opsional: low | medium | high | xhigh | max</li>
            <li>AI_PROVIDER — anthropic (bawaan) atau mock (hanya pengembangan, berlabel DEMO)</li>
          </ul>
        </div>
      </section>

      <AIConfigForm
        initial={{
          scope: Number(weights.scope ?? 35),
          topic: Number(weights.topic ?? 30),
          methodology: Number(weights.methodology ?? 15),
          keyword: Number(weights.keyword ?? 10),
          subject: Number(weights.subject ?? 10),
          userPerHour: Number(rl.user_per_hour ?? 20),
          adminPerHour: Number(rl.admin_per_hour ?? 300),
        }}
      />

      <section aria-labelledby="use-h" className="mt-8">
        <h2 id="use-h" className="mb-3 text-lg font-semibold">Penggunaan 30 hari terakhir</h2>
        <Table caption="Penggunaan AI per fitur, 30 hari terakhir">
          <THead>
            <TR><TH>Fitur</TH><TH className="text-right">Panggilan</TH><TH className="text-right">Gagal</TH><TH className="text-right">Token masuk</TH><TH className="text-right">Token keluar</TH><TH className="text-right">Rata-rata</TH></TR>
          </THead>
          <TBody>
            {usage.map((u) => (
              <TR key={u.feature}>
                <TD>{FEATURE_LABEL[u.feature]}</TD>
                <TD className="text-right tabular">{formatNumber(u.calls)}</TD>
                <TD className="text-right tabular">{formatNumber(u.failed)}</TD>
                <TD className="text-right tabular">{formatNumber(u.input)}</TD>
                <TD className="text-right tabular">{formatNumber(u.output)}</TD>
                <TD className="text-right tabular">{u.avgSec === null ? "—" : `${u.avgSec.toFixed(1)} dtk`}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        {recentErrors && recentErrors.length ? (
          <div className="mt-6">
            <h3 className="mb-2 text-base font-semibold">Kegagalan terbaru</h3>
            <ul className="divide-y divide-line rounded-lg border border-line bg-white text-sm">
              {recentErrors.map((r) => (
                <li key={r.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
                  <span className="w-40 shrink-0 text-xs text-ink-muted">{formatDateTime(r.created_at)}</span>
                  <span className="w-36 shrink-0">{FEATURE_LABEL[r.feature] ?? r.feature}</span>
                  <Badge tone="warning">{r.status}</Badge>
                  <span className="min-w-0 flex-1 truncate text-xs text-ink-muted" title={r.error_message ?? undefined}>{r.error_message ?? "—"}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
