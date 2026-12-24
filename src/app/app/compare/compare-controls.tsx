"use client";

import { useRouter } from "next/navigation";
import { Eraser, X } from "lucide-react";
import { toast } from "sonner";

import { clearComparison, removeFromComparison } from "@/app/app/journals/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";

export function RemoveFromComparisonButton({ journalId, name }: { journalId: string; name: string }) {
  const router = useRouter();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={`Hapus ${name} dari perbandingan`}
      onClick={async () => {
        const res = await removeFromComparison(journalId);
        if (!res.ok) toast.error(res.error);
        router.refresh();
      }}
    >
      <X aria-hidden="true" />
    </Button>
  );
}

export function ClearComparisonButton() {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={<Button variant="secondary"><Eraser aria-hidden="true" /> Kosongkan</Button>}
      title="Kosongkan perbandingan?"
      description="Jurnal tidak terhapus dari database maupun dari daftar simpanan Anda."
      confirmLabel="Kosongkan"
      onConfirm={async () => {
        const res = await clearComparison();
        if (res.ok) toast.success(res.message ?? "");
        else toast.error(res.error);
        router.refresh();
      }}
    />
  );
}
