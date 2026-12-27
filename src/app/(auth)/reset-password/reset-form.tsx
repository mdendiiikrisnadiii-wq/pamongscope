"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { newPasswordSchema } from "@/lib/validation/auth";
import { resetPasswordAction } from "../actions";

type Values = { password: string; confirmPassword: string };

export function ResetForm() {
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const form = useForm<Values>({ resolver: zodResolver(newPasswordSchema), defaultValues: { password: "", confirmPassword: "" } });
  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const r = await resetPasswordAction(values);
      if (r && !r.ok) setError(r.error);
    }),
  );
  return (
    <form method="post" onSubmit={onSubmit} noValidate className="space-y-5">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Field id="password" label="Kata sandi baru" required error={form.formState.errors.password?.message}>
        <Input type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field id="confirmPassword" label="Ulangi kata sandi" required error={form.formState.errors.confirmPassword?.message}>
        <Input type="password" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : "Simpan kata sandi"}</Button>
    </form>
  );
}
