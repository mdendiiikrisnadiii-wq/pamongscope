"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, PlugZap } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { type AISettingsInput, aiSettingsSchema } from "@/lib/validation/settings";

import { saveAISettings, testAIConnection } from "../settings/actions";

const WEIGHTS = [
  { key: "scope", label: "Kesesuaian Focus & Scope" },
  { key: "topic", label: "Kesesuaian topik" },
  { key: "methodology", label: "Metodologi & jenis artikel" },
  { key: "keyword", label: "Kata kunci" },
  { key: "subject", label: "Bidang ilmu" },
] as const;

export function AIConfigForm({ initial }: { initial: AISettingsInput }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const form = useForm<AISettingsInput>({ resolver: zodResolver(aiSettingsSchema) as never, defaultValues: initial });
  const e = form.formState.errors;
  const w = useWatch({ control: form.control, name: ["scope", "topic", "methodology", "keyword", "subject"] });
  const total = w.reduce((s, x) => s + (Number(x) || 0), 0);

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={form.handleSubmit((values) =>
        startTransition(async () => {
          const res = await saveAISettings(values);
          if (!res.ok) {
            toast.error(res.error);
            Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof AISettingsInput, { message: m }));
            return;
          }
          toast.success(res.message ?? "Tersimpan.");
          form.reset(values);
          router.refresh();
        }),
      )}
    >
      <fieldset className="rounded-lg border border-line bg-white p-6 shadow-card">
        <legend className="sr-only">Bobot skor</legend>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Bobot skor kesesuaian</h2>
          <p className={`text-sm font-semibold tabular ${total === 100 ? "text-success-700" : "text-danger-700"}`} aria-live="polite">
            Total {total}/100{total === 100 ? "" : " — harus tepat 100"}
          </p>
        </div>
        <p className="mt-1 text-sm text-ink-muted">
          Preferensi pengguna (SINTA, APC, indeksasi, bahasa) berfungsi sebagai filter dan tidak memengaruhi skor. Jurnal tanpa Focus & Scope kehilangan komponen scope sepenuhnya.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-5">
          {WEIGHTS.map((x) => (
            <Field key={x.key} id={`w-${x.key}`} label={x.label} error={e[x.key]?.message}>
              <Input type="number" inputMode="numeric" min={0} max={100} {...form.register(x.key)} />
            </Field>
          ))}
        </div>
      </fieldset>

      <fieldset className="rounded-lg border border-line bg-white p-6 shadow-card">
        <legend className="sr-only">Batas penggunaan</legend>
        <h2 className="text-lg font-semibold">Batas penggunaan AI per jam</h2>
        <p className="mt-1 text-sm text-ink-muted">Satu analisis artikel memakai 2 permintaan; satu SK memakai 1 permintaan per langkah halaman.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field id="rl-user" label="Pengguna (dosen/praja)" error={e.userPerHour?.message}>
            <Input type="number" inputMode="numeric" min={1} {...form.register("userPerHour")} />
          </Field>
          <Field id="rl-admin" label="Administrator" error={e.adminPerHour?.message}>
            <Input type="number" inputMode="numeric" min={1} {...form.register("adminPerHour")} />
          </Field>
        </div>
      </fieldset>

      <Button type="submit" disabled={pending || !form.formState.isDirty || total !== 100}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Simpan konfigurasi
      </Button>
    </form>
  );
}

export function TestConnectionButton({ disabled }: { disabled: boolean }) {
  const [pending, startTransition] = React.useTransition();
  const [result, setResult] = React.useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div>
      <Button
        type="button"
        variant="secondary"
        disabled={disabled || pending}
        onClick={() =>
          startTransition(async () => {
            const res = await testAIConnection();
            setResult(
              res.ok && res.data
                ? { ok: true, text: `${res.data.isDemo ? "DEMO — " : ""}model ${res.data.model} menjawab dalam ${(res.data.durationMs / 1000).toFixed(1)} detik.` }
                : { ok: false, text: res.ok ? "Tidak ada jawaban." : res.error },
            );
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <PlugZap aria-hidden="true" />} Uji koneksi
      </Button>
      {result ? (
        <Alert tone={result.ok ? "success" : "danger"} title={result.ok ? "Koneksi berhasil" : "Koneksi gagal"} className="mt-3">
          {result.text}
        </Alert>
      ) : null}
    </div>
  );
}
