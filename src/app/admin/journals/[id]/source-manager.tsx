"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { SOURCE_TYPE_LABEL, type SourceInput } from "@/lib/validation/journal";

import { addJournalSource, removeJournalSource } from "../actions";

export function AddSourceButton({ journalId }: { journalId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const today = new Date().toISOString().slice(0, 10);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const input: SourceInput = {
      journalId,
      sourceType: String(fd.get("sourceType")) as SourceInput["sourceType"],
      url: String(fd.get("url") ?? ""),
      title: String(fd.get("title") ?? ""),
      accessedAt: String(fd.get("accessedAt") ?? ""),
      notes: String(fd.get("notes") ?? ""),
    };
    startTransition(async () => {
      const res = await addJournalSource(input);
      if (!res.ok) {
        setFormError(res.error);
        setErrors(res.fieldErrors ?? {});
        return;
      }
      toast.success(res.message ?? "Ditambahkan.");
      setOpen(false);
      setErrors({});
      setFormError(null);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm" className="mt-4 w-full"><Plus aria-hidden="true" /> Tambah sumber</Button>
      </DialogTrigger>
      <DialogContent title="Tambah sumber informasi" description="Catat dari mana data jurnal diperoleh agar pengguna dapat menelusurinya.">
        <form onSubmit={submit} className="space-y-4" noValidate>
          {formError ? <p role="alert" className="text-sm font-medium text-danger-700">{formError}</p> : null}
          <Field id="src-type" label="Jenis sumber" required>
            <NativeSelect name="sourceType" defaultValue="official_website">
              {Object.entries(SOURCE_TYPE_LABEL)
                .filter(([k]) => k !== "sk_document")
                .map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
            </NativeSelect>
          </Field>
          <Field id="src-url" label="URL" error={errors.url}>
            <Input name="url" type="url" placeholder="https://" />
          </Field>
          <Field id="src-title" label="Judul / keterangan" error={errors.title}>
            <Input name="title" />
          </Field>
          <Field id="src-date" label="Tanggal diakses" error={errors.accessedAt}>
            <Input name="accessedAt" type="date" defaultValue={today} max={today} />
          </Field>
          <Field id="src-notes" label="Catatan" error={errors.notes}>
            <Textarea name="notes" rows={2} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Simpan sumber
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveSourceButton({ sourceId, journalId }: { sourceId: string; journalId: string }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={<Button variant="ghost" size="icon" aria-label="Hapus sumber"><Trash2 aria-hidden="true" /></Button>}
      title="Hapus sumber ini?"
      description="Penghapusan tercatat di audit log."
      confirmLabel="Hapus"
      tone="danger"
      onConfirm={async () => {
        const res = await removeJournalSource(sourceId, journalId);
        if (res.ok) toast.success(res.message ?? "Dihapus.");
        else toast.error(res.error);
        router.refresh();
      }}
    />
  );
}

