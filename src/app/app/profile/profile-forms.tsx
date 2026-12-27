"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { type ProfileInput, profileSchema } from "@/lib/validation/auth";

import { changePassword, updateProfile } from "./actions";

export function ProfileForm({ initial, email }: { initial: ProfileInput; email: string }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), defaultValues: initial });
  const e = form.formState.errors;
  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit((values) =>
        startTransition(async () => {
          const res = await updateProfile(values);
          if (!res.ok) {
            toast.error(res.error);
            Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof ProfileInput, { message: m }));
            return;
          }
          toast.success(res.message ?? "Tersimpan.");
          form.reset(values);
          router.refresh();
        }),
      )}
    >
      <Field id="p-email" label="Email" description="Email tidak dapat diubah dari aplikasi. Hubungi administrator bila perlu.">
        <Input value={email} readOnly disabled />
      </Field>
      <Field id="p-name" label="Nama lengkap" required error={e.fullName?.message}>
        <Input autoComplete="name" {...form.register("fullName")} />
      </Field>
      <Field id="p-type" label="Jenis pengguna" error={e.userType?.message}>
        <NativeSelect {...form.register("userType")}>
          <option value="dosen">Dosen</option>
          <option value="praja">Praja</option>
          <option value="lainnya">Lainnya</option>
        </NativeSelect>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="p-inst" label="Institusi" error={e.institution?.message}>
          <Input autoComplete="organization" {...form.register("institution")} />
        </Field>
        <Field id="p-unit" label="Fakultas / program studi / unit" error={e.unit?.message}>
          <Input {...form.register("unit")} />
        </Field>
      </div>
      <Field id="p-nid" label="NIDN / NPP / NPP praja (opsional)" error={e.identityNumber?.message}>
        <Input {...form.register("identityNumber")} />
      </Field>
      <Button type="submit" disabled={pending || !form.formState.isDirty}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Simpan profil
      </Button>
    </form>
  );
}

export function PasswordForm() {
  const [values, setValues] = React.useState({ currentPassword: "", password: "", confirmPassword: "" });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, startTransition] = React.useTransition();
  const set = (k: keyof typeof values) => (ev: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [k]: ev.target.value }));
  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        startTransition(async () => {
          const res = await changePassword(values);
          if (!res.ok) {
            setErrors(res.fieldErrors ?? {});
            toast.error(res.error);
            return;
          }
          setErrors({});
          setValues({ currentPassword: "", password: "", confirmPassword: "" });
          toast.success(res.message ?? "Kata sandi diperbarui.");
        });
      }}
    >
      <Field id="pw-current" label="Kata sandi saat ini" required error={errors.currentPassword}>
        <Input type="password" autoComplete="current-password" value={values.currentPassword} onChange={set("currentPassword")} />
      </Field>
      <Field id="pw-new" label="Kata sandi baru" required error={errors.password} description="Minimal 8 karakter, mengandung huruf dan angka.">
        <Input type="password" autoComplete="new-password" value={values.password} onChange={set("password")} />
      </Field>
      <Field id="pw-confirm" label="Ulangi kata sandi baru" required error={errors.confirmPassword}>
        <Input type="password" autoComplete="new-password" value={values.confirmPassword} onChange={set("confirmPassword")} />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Ganti kata sandi
      </Button>
    </form>
  );
}
