"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";
import { signInAction } from "../actions";

export function LoginForm({ next }: { next?: string }) {
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const result = await signInAction(values, next);
      if (result && !result.ok) {
        setServerError(result.error);
        Object.entries(result.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof LoginInput, { message: m }));
      }
    });
  });

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="space-y-5">
      {serverError ? <Alert tone="danger" title="Gagal masuk">{serverError}</Alert> : null}
      <Field id="email" label="Email" required error={form.formState.errors.email?.message}>
        <Input type="email" autoComplete="email" inputMode="email" {...form.register("email")} />
      </Field>
      <Field id="password" label="Kata sandi" required error={form.formState.errors.password?.message}>
        <Input type="password" autoComplete="current-password" {...form.register("password")} />
      </Field>
      <div className="flex items-center justify-end text-sm">
        <Link href="/forgot-password" className="text-navy-800 underline decoration-gold-400 underline-offset-4 hover:decoration-navy-800">
          Lupa kata sandi?
        </Link>
      </div>
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {pending ? "Memeriksa…" : "Masuk"}
      </Button>
    </form>
  );
}
