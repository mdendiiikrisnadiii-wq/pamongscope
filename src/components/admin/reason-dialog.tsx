"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";

/** Dialog that asks for a written reason before running a sensitive admin action. */
export function ReasonDialog({
  trigger,
  title,
  description,
  label = "Alasan",
  confirmLabel,
  tone = "primary",
  minLength = 5,
  children,
  onSubmit,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: string;
  label?: string;
  confirmLabel: string;
  tone?: "primary" | "danger";
  minLength?: number;
  children?: React.ReactNode;
  onSubmit: (reason: string) => Promise<ActionResult<unknown>>;
}) {
  const router = useRouter();
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reason.trim().length < minLength) {
      setError(`Tuliskan minimal ${minLength} karakter.`);
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await onSubmit(reason.trim());
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(res.message ?? "Tersimpan.");
      setOpen(false);
      setReason("");
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={title} description={description}>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {children}
          <Field id={`${id}-reason`} label={label} required error={error ?? undefined} description="Tercatat di audit log.">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
            <Button type="submit" variant={tone === "danger" ? "danger" : "primary"} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {confirmLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
