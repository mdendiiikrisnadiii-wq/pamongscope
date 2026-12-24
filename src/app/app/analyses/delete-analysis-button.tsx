"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";

import { deleteAnalysis } from "../matcher/actions";

export function DeleteAnalysisButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={<Button variant="ghost" size="icon" aria-label={`Hapus analisis ${title}`}><Trash2 aria-hidden="true" /></Button>}
      title="Hapus analisis ini?"
      description="Teks naskah, hasil analisis dan rekomendasinya dihapus permanen dan tidak dapat dipulihkan."
      confirmLabel="Hapus permanen"
      tone="danger"
      onConfirm={async () => {
        const res = await deleteAnalysis(id);
        if (res.ok) toast.success(res.message ?? "Dihapus.");
        else toast.error(res.error);
        router.refresh();
      }}
    />
  );
}
