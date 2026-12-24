"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, Ban, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";

import { archiveDocument, rejectDocument } from "../actions";

export function DocumentActions({ documentId, canReject, canArchive }: { documentId: string; canReject: boolean; canArchive: boolean }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function submitReject(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await rejectDocument(documentId, reason);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(res.message ?? "Dokumen ditolak.");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      {canReject ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost"><Ban aria-hidden="true" /> Tolak dokumen</Button>
          </DialogTrigger>
          <DialogContent title="Tolak dokumen SK" description="Dokumen dan riwayatnya tetap tersimpan. Baris ekstraksi yang belum diterapkan ikut ditolak.">
            <form onSubmit={submitReject} className="space-y-4">
              <Field id="reject-reason" label="Alasan penolakan" required error={error ?? undefined}>
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} />
              </Field>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
                <Button type="submit" variant="danger" disabled={pending}>
                  {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Tolak dokumen
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
      {canArchive ? (
        <ConfirmDialog
          trigger={<Button variant="ghost"><Archive aria-hidden="true" /> Arsipkan</Button>}
          title="Arsipkan dokumen?"
          description="Dokumen arsip tidak tampil di antrean kerja. Berkas tidak dihapus."
          confirmLabel="Arsipkan"
          onConfirm={async () => {
            const res = await archiveDocument(documentId);
            if (res.ok) toast.success(res.message ?? "Diarsipkan.");
            else toast.error(res.error);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
