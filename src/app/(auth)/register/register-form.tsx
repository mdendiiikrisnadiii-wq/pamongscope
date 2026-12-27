"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, NativeSelect } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { registerSchema, type RegisterInput } from "@/lib/validation/auth";
import { signUpAction } from "../actions";

export function RegisterForm({ approvalMode }: { approvalMode: boolean }) {
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: "", email: "", userType: "dosen", institution: "", password: "", confirmPassword: "", consent: false as unknown as true },
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = await signUpAction(values);
      if (!result) return;
      if (!result.ok) {
        setServerError(result.error);
        Object.entries(result.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof RegisterInput, { message: m }));
      } else {
        setDone(result.message ?? "Pendaftaran berhasil.");
      }
    });
  });

  if (done) {
    return (
      <div className="rounded-lg border border-line bg-white p-6">
        <MailCheck className="size-7 text-success-700" aria-hidden="true" />
        <p className="mt-3 font-display text-xl font-semibold text-navy-900">Periksa email Anda</p>
        <p className="mt-2 text-sm text-ink-muted">{done}</p>
        {approvalMode ? <p className="mt-2 text-sm text-ink-muted">Setelah email dikonfirmasi, akun menunggu persetujuan administrator.</p> : null}
      </div>
    );
  }

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="space-y-5">
      {serverError ? <Alert tone="danger" title="Pendaftaran gagal">{serverError}</Alert> : null}
      <Field id="fullName" label="Nama lengkap" required error={errors.fullName?.message}>
        <Input autoComplete="name" {...form.register("fullName")} />
      </Field>
      <Field id="email" label="Email" required error={errors.email?.message}>
        <Input type="email" autoComplete="email" inputMode="email" {...form.register("email")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="userType" label="Jenis pengguna" required error={errors.userType?.message}>
          <NativeSelect {...form.register("userType")}>
            <option value="dosen">Dosen</option>
            <option value="praja">Praja</option>
            <option value="lainnya">Lainnya</option>
          </NativeSelect>
        </Field>
        <Field id="institution" label="Institusi / unit" error={errors.institution?.message} description="Opsional">
          <Input autoComplete="organization" {...form.register("institution")} />
        </Field>
      </div>
      <Field id="password" label="Kata sandi" required error={errors.password?.message} description="Minimal 8 karakter, berisi huruf dan angka.">
        <Input type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field id="confirmPassword" label="Ulangi kata sandi" required error={errors.confirmPassword?.message}>
        <Input type="password" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      <div className="space-y-1.5">
        <div className="flex items-start gap-3">
          <Checkbox id="consent" className="mt-0.5" aria-invalid={errors.consent ? true : undefined} aria-describedby={errors.consent ? "consent-err" : undefined} {...form.register("consent")} />
          <label htmlFor="consent" className="text-sm text-ink-muted">
            Saya memahami bahwa artikel yang saya analisis bersifat privat, berkas unggahan dihapus setelah dibaca, dan skor
            kesesuaian AI bukan jaminan artikel diterima.
          </label>
        </div>
        {errors.consent ? <p id="consent-err" role="alert" className="text-xs font-medium text-danger-700">! {errors.consent.message}</p> : null}
      </div>
      {approvalMode ? (
        <Alert tone="info" title="Pendaftaran memerlukan persetujuan">Akun baru diaktifkan setelah disetujui administrator.</Alert>
      ) : null}
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {pending ? "Mendaftarkan…" : "Daftar akun"}
      </Button>
    </form>
  );
}
