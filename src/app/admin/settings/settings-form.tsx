"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type AppSettingsInput, BUCKET_LIMIT_MB, appSettingsSchema } from "@/lib/validation/settings";

import { saveAppSettings } from "./actions";

export function SettingsForm({ initial }: { initial: AppSettingsInput }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const form = useForm<AppSettingsInput>({ resolver: zodResolver(appSettingsSchema) as never, defaultValues: initial });
  const e = form.formState.errors;
  const mode = useWatch({ control: form.control, name: "registrationMode" });

  return (
    <form
      noValidate
      className="space-y-8"
      onSubmit={form.handleSubmit((values) =>
        startTransition(async () => {
          const res = await saveAppSettings(values);
          if (!res.ok) {
            toast.error(res.error);
            Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof AppSettingsInput, { message: m }));
            return;
          }
          toast.success(res.message ?? "Tersimpan.");
          form.reset(values);
          router.refresh();
        }),
      )}
    >
      <fieldset className="rounded-lg border border-line bg-white p-6 shadow-card">
        <legend className="sr-only">Registrasi</legend>
        <h2 className="text-lg font-semibold">Registrasi pengguna</h2>
        <p className="mt-1 text-sm text-ink-muted">Registrasi publik selalu membuat akun berperan pengguna. Administrator hanya dibuat melalui bootstrap atau oleh administrator lain.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Mode registrasi">
          {([
            { v: "open", t: "Terbuka", d: "Akun baru langsung aktif setelah email dikonfirmasi." },
            { v: "approval", t: "Perlu persetujuan", d: "Akun baru menunggu persetujuan di User Management sebelum dapat masuk." },
          ] as const).map((o) => (
            <label
              key={o.v}
              className={`flex cursor-pointer gap-3 rounded-md border p-4 transition-colors duration-150 ${mode === o.v ? "border-navy-700 bg-navy-50" : "border-line-strong hover:border-navy-700"}`}
            >
              <input type="radio" value={o.v} {...form.register("registrationMode")} className="mt-1 accent-navy-700" />
              <span>
                <span className="block text-sm font-semibold">{o.t}</span>
                <span className="block text-xs text-ink-muted">{o.d}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="rounded-lg border border-line bg-white p-6 shadow-card">
        <legend className="sr-only">Unggahan</legend>
        <h2 className="text-lg font-semibold">Batas unggahan</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field id="s-sk" label="Ukuran maksimum PDF SK (MB)" description={`Batas keras penyimpanan: ${BUCKET_LIMIT_MB.sk} MB.`} error={e.skMaxMb?.message}>
            <Input type="number" inputMode="numeric" min={1} max={BUCKET_LIMIT_MB.sk} {...form.register("skMaxMb")} />
          </Field>
          <Field id="s-art" label="Ukuran maksimum naskah artikel (MB)" description={`Batas keras penyimpanan: ${BUCKET_LIMIT_MB.article} MB.`} error={e.articleMaxMb?.message}>
            <Input type="number" inputMode="numeric" min={1} max={BUCKET_LIMIT_MB.article} {...form.register("articleMaxMb")} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="rounded-lg border border-line bg-white p-6 shadow-card">
        <legend className="sr-only">Pemrosesan</legend>
        <h2 className="text-lg font-semibold">Pemrosesan dan penyimpanan data</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field id="s-chunk" label="Halaman SK per langkah AI" description="Lebih kecil = tiap langkah lebih cepat, total panggilan lebih banyak." error={e.extractionPagesPerChunk?.message}>
            <Input type="number" inputMode="numeric" min={1} max={5} {...form.register("extractionPagesPerChunk")} />
          </Field>
          <Field id="s-cand" label="Kandidat jurnal per analisis" description="Jumlah jurnal dari database yang dinilai AI." error={e.matcherCandidateLimit?.message}>
            <Input type="number" inputMode="numeric" min={5} max={40} {...form.register("matcherCandidateLimit")} />
          </Field>
          <Field id="s-ret" label="Masa simpan analisis (hari)" description="Analisis lebih lama dihapus oleh tugas pembersihan terjadwal." error={e.analysisRetentionDays?.message}>
            <Input type="number" inputMode="numeric" min={30} max={3650} {...form.register("analysisRetentionDays")} />
          </Field>
        </div>
      </fieldset>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending || !form.formState.isDirty}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Simpan pengaturan
        </Button>
        {form.formState.isDirty ? <span className="text-xs text-ink-muted">Ada perubahan yang belum disimpan.</span> : null}
      </div>
    </form>
  );
}
